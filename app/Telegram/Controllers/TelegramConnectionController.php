<?php

namespace App\Telegram\Controllers;

use App\Models\User;

use App\Telegram\Models\TelegramConnection;
use App\Telegram\Models\TelegramLinkToken;
use App\Telegram\Services\TelegramBotAdminService;
use App\Telegram\Support\TelegramNotificationPreferences;
use App\Telegram\Notifications\TelegramIntegrationTestNotification;
use Illuminate\Support\Facades\Notification;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

final class TelegramConnectionController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json([
            'telegram' => $this->payload($request->user(), $request->user()->telegramConnection),
        ]);
    }

    public function connect(Request $request): JsonResponse
    {
        abort_unless(
            \App\Telegram\Support\TelegramSettings::isOperational()
                && filled($this->botUsername()),
            Response::HTTP_SERVICE_UNAVAILABLE,
            __('Telegram notifications are not available right now.'),
        );

        app(TelegramBotAdminService::class)->ensureWebhook();

        $plainToken = Str::random(48);
        $ttl = max(
            1,
            min(30, (int) config('services.telegram.link_token_ttl_minutes', 10)),
        );
        $expiresAt = now()->addMinutes($ttl);

        DB::transaction(function () use ($request, $plainToken, $expiresAt): void {
            TelegramLinkToken::query()
                ->where('user_id', $request->user()->id)
                ->whereNull('consumed_at')
                ->delete();

            TelegramLinkToken::query()->create([
                'user_id' => $request->user()->id,
                'token_hash' => hash('sha256', $plainToken),
                'expires_at' => $expiresAt,
            ]);
        });

        return response()->json([
            'telegram' => [
                'connect_url' => sprintf(
                    'https://t.me/%s?start=%s',
                    $this->botUsername(),
                    $plainToken,
                ),
                'expires_at' => $expiresAt->toIso8601String(),
            ],
        ], Response::HTTP_CREATED);
    }

    public function update(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validate([
            'notifications_enabled' => ['sometimes', 'boolean'],
            'preferences' => ['sometimes', 'array'],
            'preferences.*' => ['boolean'],
        ]);
        foreach ($data['preferences'] ?? [] as $key => $value) {
            if (!TelegramNotificationPreferences::allowed($user, (string) $key)) {
                throw ValidationException::withMessages([
                    'preferences' => __('One or more Telegram notification preferences are invalid.'),
                ]);
            }
        }

        $connection = DB::transaction(function () use ($user, $data): TelegramConnection {
            $connection = $user->telegramConnection()->lockForUpdate()->first();
            if (!$connection) {
                throw ValidationException::withMessages([
                    'telegram' => __('Connect Telegram before changing notification settings.'),
                ]);
            }

            $connection->update([
                'notifications_enabled' => $data['notifications_enabled'] ?? $connection->notifications_enabled,
                'notification_preferences' => [
                    ...$connection->notificationPreferences(),
                    ...array_map(fn ($value) => (bool) $value, $data['preferences'] ?? []),
                ],
            ]);

            return $connection;
        }, 3);

        return response()->json(['telegram' => $this->payload($user, $connection)]);
    }

    public function sendTest(Request $request): JsonResponse
    {
        abort_unless(
            \App\Telegram\Support\TelegramSettings::isOperational(),
            Response::HTTP_SERVICE_UNAVAILABLE,
            __('Telegram notifications are unavailable.'),
        );
        abort_unless($request->user()->telegramConnection()->exists(),
            Response::HTTP_UNPROCESSABLE_ENTITY,
            __('Connect Telegram before sending a test notification.'),
        );

        try {
            Notification::sendNow($request->user(), new TelegramIntegrationTestNotification());
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                'telegram' => __('Telegram test notification could not be delivered.'),
            ]);
        }

        return response()->json(['telegram' => ['test_sent' => true]]);
    }

    public function disconnect(Request $request): Response
    {
        DB::transaction(function () use ($request): void {
            $request->user()->telegramConnection()->delete();

            TelegramLinkToken::query()
                ->where('user_id', $request->user()->id)
                ->delete();
        });

        return response()->noContent();
    }

    /** @return array<string, mixed> */
    private function payload(User $user, ?TelegramConnection $connection): array
    {
        return [
            'enabled' => \App\Telegram\Support\TelegramSettings::isOperational(),
            'connected' => $connection !== null,
            'username' => $connection?->telegram_username,
            'connected_at' => $connection?->connected_at?->toIso8601String(),
            'last_seen_at' => $connection?->last_seen_at?->toIso8601String(),
            'bot_username' => $this->botUsername(),
            'notifications_enabled' => $connection?->notifications_enabled ?? true,
            'delivery_status' => $connection?->delivery_status ?? 'unknown',
            'last_delivery_at' => $connection?->last_delivery_at?->toIso8601String(),
            'last_failed_at' => $connection?->last_failed_at?->toIso8601String(),
            'preferences' => array_filter(
                $connection?->notificationPreferences() ?? TelegramNotificationPreferences::defaults(),
                fn (string $key) => TelegramNotificationPreferences::allowed($user, $key),
                ARRAY_FILTER_USE_KEY,
            ),
        ];
    }

    private function botUsername(): string
    {
        return ltrim((string) \App\Telegram\Support\TelegramSettings::get('bot_username'), '@');
    }
}
