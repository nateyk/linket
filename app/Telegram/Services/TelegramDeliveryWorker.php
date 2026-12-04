<?php

namespace App\Telegram\Services;

use App\Models\User;
use App\Notifications\NotificationOutbox;
use App\Telegram\Models\TelegramConnection;
use App\Telegram\Models\TelegramDelivery;
use App\Telegram\Support\TelegramSettings;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\RateLimiter;
use Throwable;

final class TelegramDeliveryWorker
{
    private const MAX_ATTEMPTS = 5;

    public function __construct(private readonly TelegramBotTransport $transport) {}

    public function drain(): int
    {
        $ids = TelegramDelivery::query()->whereIn('status', ['pending', 'sending'])
            ->where('available_at', '<=', now())->oldest('available_at')->limit(20)->pluck('event_id');

        $failures = 0;
        foreach ($ids as $id) {
            try {
                $this->send($id);
            } catch (Throwable $error) {
                $failures++;
                // Provider exception text can include the bot token or request data.
                Log::warning('Telegram delivery worker failed.', ['event_id' => $id, 'exception_type' => $error::class]);
            }
        }

        return $failures;
    }

    private function send(string $id): void
    {
        $delivery = $this->claim($id);
        if (!$delivery) {
            return;
        }

        $event = $delivery->event;
        $target = $this->eligibleTarget($delivery);
        if ($target === null) {
            $delivery->update(['status' => 'skipped', 'error_code' => 'delivery_ineligible']);

            return;
        }
        [$recipient, $connection] = $target;

        $payload = DB::transaction(fn () => app(NotificationOutbox::class)->telegramPayload($event, $recipient, $connection->language_code));
        if (!$payload) {
            $delivery->update(['status' => 'skipped', 'error_code' => 'event_ineligible']);

            return;
        }

        if (!$this->reserveRateSlot($connection)) {
            $delivery->update(['status' => 'pending', 'attempts' => $delivery->attempts - 1, 'available_at' => now()->addSeconds(2)]);

            return;
        }

        $result = $this->transport->send($connection->telegram_chat_id, $payload);
        if (isset($result['retry_after'])) {
            Cache::put('telegram-delivery:cooldown', true, $result['retry_after']);
        }

        DB::transaction(fn () => $this->finish($delivery, $connection, $result), 3);
    }

    /** @return array{User, TelegramConnection}|null */
    private function eligibleTarget(TelegramDelivery $delivery): ?array
    {
        if (!TelegramSettings::isOperational()) {
            return null;
        }

        $recipient = User::query()->find($delivery->event->recipient_id);
        if (!$recipient) {
            return null;
        }

        $connection = $recipient->telegramConnection()
            ->where('generation', $delivery->connection_generation)->first();

        return TelegramDeliveryQueue::accepts($delivery->event, $recipient, $connection)
            ? [$recipient, $connection]
            : null;
    }

    private function claim(string $id): ?TelegramDelivery
    {
        return DB::transaction(function () use ($id): ?TelegramDelivery {
            $delivery = TelegramDelivery::query()->whereIn('status', ['pending', 'sending'])
                ->where('available_at', '<=', now())->lockForUpdate()->find($id);
            if (!$delivery) {
                return null;
            }
            if ($delivery->attempts >= self::MAX_ATTEMPTS) {
                $delivery->update(['status' => 'failed', 'error_code' => $delivery->error_code ?? 'attempts_exhausted']);

                return null;
            }

            $delivery->update([
                'status' => 'sending',
                'attempts' => $delivery->attempts + 1,
                'available_at' => now()->addMinutes(2),
            ]);

            return $delivery;
        }, 3);
    }

    private function reserveRateSlot(TelegramConnection $connection): bool
    {
        $chatKey = 'telegram-delivery:chat:'.$connection->id;
        if (Cache::has('telegram-delivery:cooldown')) {
            return false;
        }
        if (RateLimiter::tooManyAttempts('telegram-delivery:bot', 20)) {
            return false;
        }
        if (RateLimiter::tooManyAttempts($chatKey, 1)) {
            return false;
        }

        RateLimiter::hit('telegram-delivery:bot', 1);
        RateLimiter::hit($chatKey, 1);

        return true;
    }

    private function finish(TelegramDelivery $delivery, TelegramConnection $connection, array $result): void
    {
        $error = $result['error'] ?? null;
        $retry = ($result['retry'] ?? false) && $delivery->attempts < self::MAX_ATTEMPTS;
        $seconds = max((int) ($result['retry_after'] ?? 0), 30 * (2 ** ($delivery->attempts - 1)));
        $updated = TelegramDelivery::query()->whereKey($delivery->getKey())
            ->where('attempts', $delivery->attempts)->where('status', 'sending')
            ->update([
                'status' => $error === null ? 'sent' : ($retry ? 'pending' : 'failed'),
                'available_at' => $retry ? now()->addSeconds($seconds + random_int(1, 10)) : now(),
                'error_code' => $error,
                'provider_message_id' => $result['message_id'] ?? null,
            ]);

        if ($updated) {
            $this->updateHealth($connection, $error);
        }
    }

    private function updateHealth(TelegramConnection $connection, ?string $error): void
    {
        $current = TelegramConnection::query()->where('generation', $connection->generation)
            ->lockForUpdate()->find($connection->id);
        if (!$current) {
            return;
        }

        $current->update($error === null
            ? ['delivery_status' => 'healthy', 'last_delivery_at' => now(), 'consecutive_failures' => 0]
            : [
                'delivery_status' => 'attention_required',
                'last_failed_at' => now(),
                'consecutive_failures' => min(65535, $current->consecutive_failures + 1),
                ...(in_array($error, ['chat_blocked', 'chat_unreachable'], true) ? ['delivery_blocked_at' => now()] : []),
            ]);
    }
}
