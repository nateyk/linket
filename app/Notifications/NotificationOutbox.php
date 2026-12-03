<?php

namespace App\Notifications;

use App\Kyc\Models\KycVerification;
use App\Kyc\Notifications\KycPendingAdminNotification;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DigitalProductReviewEvent;
use App\Storefront\Notifications\ProductModerationNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use LogicException;
use Throwable;

final class NotificationOutbox
{
    public function record(NotificationEventType $type, int $aggregateId, int $recipientId): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Record notification events in the same transaction as their domain change.');
        }

        NotificationOutboxMessage::query()->createOrFirst([
            'event_type' => $type->value,
            'aggregate_id' => $aggregateId,
            'recipient_id' => $recipientId,
        ], ['available_at' => now()]);
    }

    public function drain(): int
    {
        $ids = NotificationOutboxMessage::query()
            ->whereNull('processed_at')
            ->where('available_at', '<=', now())
            ->orderBy('available_at')
            ->orderBy('id')
            ->limit(100)
            ->pluck('id');

        $failures = 0;
        foreach ($ids as $id) {
            try {
                DB::transaction(fn () => $this->deliver($id), 3);
            } catch (Throwable $exception) {
                $failures++;
                Log::warning('Notification outbox delivery failed.', [
                    'event_id' => $id,
                    'exception_type' => $exception::class,
                ]);
                DB::transaction(fn () => $this->delayRetry($id), 3);
            }
        }

        return $failures;
    }

    private function deliver(string $id): void
    {
        $message = $this->lockPending($id);
        if (!$message) {
            return;
        }

        $recipient = User::query()->with('roles')->find($message->recipient_id);
        $notification = $recipient ? match ($message->event_type) {
            NotificationEventType::KycReviewRequested => $this->kycReviewNotification($message, $recipient),
            NotificationEventType::ProductModerationDecided => $this->productModerationNotification($message, $recipient),
        } : null;

        if ($notification && $recipient) {
            $recipient->notifications()->firstOrCreate(
                ['id' => $message->id],
                ['type' => $notification::class, 'data' => $notification->toDatabase($recipient)],
            );
        }

        $message->forceFill([
            'processed_at' => now(),
            'outcome' => $notification ? 'delivered' : 'skipped',
        ])->save();
    }

    private function kycReviewNotification(
        NotificationOutboxMessage $message,
        User $recipient,
    ): ?KycPendingAdminNotification {
        if (!$recipient->can('admin.access')) {
            return null;
        }

        $verification = KycVerification::query()->find($message->aggregate_id);

        return $verification?->isPending() ? new KycPendingAdminNotification($verification) : null;
    }

    private function productModerationNotification(
        NotificationOutboxMessage $message,
        User $recipient,
    ): ?ProductModerationNotification {
        $review = DigitalProductReviewEvent::query()->find($message->aggregate_id);
        if (!$review || ($review->notification_snapshot['creator_id'] ?? null) !== $recipient->id) {
            return null;
        }

        $productId = DigitalProduct::query()
            ->whereKey($review->digital_product_id)
            ->where('user_id', $recipient->id)
            ->lockForUpdate()
            ->value('id');

        return $productId !== null ? ProductModerationNotification::fromReview($review) : null;
    }

    private function delayRetry(string $id): void
    {
        $message = $this->lockPending($id);
        if (!$message) {
            return;
        }

        $message->forceFill([
            'attempts' => $message->attempts + 1,
            'available_at' => now()->addMinutes(2 ** min($message->attempts, 6)),
        ])->save();
    }

    private function lockPending(string $id): ?NotificationOutboxMessage
    {
        return NotificationOutboxMessage::query()
            ->whereNull('processed_at')
            ->where('available_at', '<=', now())
            ->lockForUpdate()
            ->find($id);
    }
}
