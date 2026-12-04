<?php

namespace App\Notifications;

use App\Conversations\Customer\Notifications\CustomerTicketReplyNotification;
use App\CreatorServices\Notifications\NewServiceInquiryNotification;
use App\Kyc\Models\KycVerification;
use App\Kyc\Notifications\KycPendingAdminNotification;
use App\Kyc\Notifications\KycStatusChanged;
use App\Models\User;
use App\Payments\Notifications\ChapaSubscriptionInboxNotification;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Notifications\CreatorFinanceNotifications;
use App\Storefront\Models\DigitalProductPayoutMethod;
use App\Storefront\Models\DigitalProductReviewEvent;
use App\Storefront\Models\PayoutAccountTransition;
use App\Storefront\Notifications\PayoutAccountChanged;
use App\Storefront\Notifications\PaymentDisputeStatusChangedNotification;
use App\Storefront\Notifications\ProductModerationNotification;
use App\Storefront\Notifications\ProductModerationSummaryNotification;
use App\Telegram\Services\TelegramDeliveryQueue;
use App\Telegram\Support\TelegramMessageFormatter;
use Illuminate\Support\Traits\Localizable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Notifications\Notification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use LogicException;
use Throwable;

final class NotificationOutbox
{
    use Localizable;

    public function __construct(private readonly NotificationInboxBroadcaster $broadcaster) {}

    public function record(
        NotificationEventType $type,
        int $aggregateId,
        int $recipientId,
        ?array $reviewIds = null,
        ?array $financialDetails = null,
    ): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Record notification events in the same transaction as their domain change.');
        }

        NotificationOutboxMessage::query()->createOrFirst([
            'event_type' => $type->value,
            'aggregate_id' => $aggregateId,
            'recipient_id' => $recipientId,
        ], [
            'available_at' => now(),
            'review_ids' => $reviewIds,
            ...($financialDetails === null ? [] : ['financial_details' => $financialDetails]),
        ]);
    }

    public function drain(): int
    {
        $ids = $this->dueMessages()
            ->orderBy('available_at')
            ->orderBy('id')
            ->limit(100)
            ->pluck('id');

        $failures = 0;
        foreach ($ids as $id) {
            try {
                DB::transaction(fn () => $this->deliver($id), 3);
                DB::transaction(fn () => $this->broadcast($id));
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
        if (!$message || $message->processed_at !== null) {
            return;
        }

        $recipient = User::query()->with('roles')->find($message->recipient_id);
        $notification = $recipient ? $this->notificationFor($message, $recipient) : null;

        $writesInbox = $message->event_type !== NotificationEventType::AdminSupportTicketOpened;
        $telegramQueued = false;
        if ($notification && $recipient) {
            if ($writesInbox) {
                $recipient->notifications()->firstOrCreate(
                    ['id' => $message->id],
                    ['type' => $notification::class, 'data' => $notification->toDatabase($recipient)],
                );
            }
            $telegramQueued = TelegramDeliveryQueue::record($message, $recipient);
        }

        $message->forceFill([
            'processed_at' => now(),
            'outcome' => $notification && ($writesInbox || $telegramQueued) ? 'delivered' : 'skipped',
            'broadcast_pending' => $writesInbox && $notification !== null,
        ])->save();
    }

    public function telegramPayload(NotificationOutboxMessage $message, User $recipient, ?string $language): ?array
    {
        $locale = explode('-', $language ?? config('app.locale'))[0];

        return $this->withLocale($locale, function () use ($message, $recipient): ?array {
            $notification = $this->notificationFor($message, $recipient);

            return $notification
                ? TelegramMessageFormatter::forEvent($message, $notification->toDatabase($recipient))
                : null;
        });
    }

    private function notificationFor(NotificationOutboxMessage $message, User $recipient): ?Notification
    {
        return match ($message->event_type) {
            NotificationEventType::ServiceInquiryReceived => $this->serviceInquiryNotification($message->aggregate_id, $recipient),
            NotificationEventType::CreatorDisputeChanged => PaymentDisputeStatusChangedNotification::forCreatorEvent($message->aggregate_id, $recipient),
            NotificationEventType::CustomerTicketReply => CustomerTicketReplyNotification::forRecipient($message->aggregate_id, $recipient),
            NotificationEventType::ChapaSubscriptionChanged => ChapaSubscriptionInboxNotification::forRecipient($message->aggregate_id, $recipient),
            NotificationEventType::AdminProductReviewRequested,
            NotificationEventType::AdminPayoutAccountReviewRequested,
            NotificationEventType::AdminWithdrawalRequested,
            NotificationEventType::AdminWithdrawalUncertain,
            NotificationEventType::AdminPaymentDisputeOpened,
            NotificationEventType::AdminTransactionMismatch,
            NotificationEventType::AdminPaymentAttemptMismatch,
            NotificationEventType::AdminSupportTicketOpened,
            NotificationEventType::AdminIncidentOpened,
            NotificationEventType::AdminIncidentRecovered => app(AdminActionNotifications::class)->forRecipient($message, $recipient),
            NotificationEventType::KycReviewRequested => $this->kycReviewNotification($message, $recipient),
            NotificationEventType::KycSubmitted,
            NotificationEventType::KycDecided => $this->kycCreatorNotification($message, $recipient),
            NotificationEventType::PayoutAccountChanged => $this->payoutAccountNotification($message, $recipient),
            NotificationEventType::ProductModerationBatchDecided => $this->productBatchNotification($message, $recipient),
            NotificationEventType::ProductModerationDecided,
            NotificationEventType::ProductReviewRequested,
            NotificationEventType::ProductAutoPublished => $this->productModerationNotification($message, $recipient),
            NotificationEventType::ChapaSaleVerified,
            NotificationEventType::ChapaRefundRecorded,
            NotificationEventType::WithdrawalRequested,
            NotificationEventType::WithdrawalApproved,
            NotificationEventType::WithdrawalPending,
            NotificationEventType::WithdrawalUncertain,
            NotificationEventType::WithdrawalSettled,
            NotificationEventType::WithdrawalFailed,
            NotificationEventType::WithdrawalRejected,
            NotificationEventType::WithdrawalCancelled => app(CreatorFinanceNotifications::class)->forRecipient($message, $recipient),
        };
    }

    private function serviceInquiryNotification(int $id, User $recipient): ?NewServiceInquiryNotification
    {
        $notification = new NewServiceInquiryNotification($id);

        return $notification->shouldSend($recipient, 'database') ? $notification : null;
    }

    private function broadcast(string $id): void
    {
        $message = $this->lockPending($id);
        if (!$message?->broadcast_pending) {
            return;
        }

        $recipient = User::query()->find($message->recipient_id);
        $notification = $recipient?->unreadNotifications()->find($id);
        if ($notification && $this->notificationFor($message, $recipient)?->toDatabase($recipient) == $notification->data) {
            $this->broadcaster->send($recipient, $notification);
        }

        $message->forceFill(['broadcast_pending' => false])->save();
    }

    private function kycReviewNotification(
        NotificationOutboxMessage $message,
        User $recipient,
    ): ?KycPendingAdminNotification {
        if (!$recipient->can('admin.access')) {
            return null;
        }

        $verification = KycVerification::query()->lockForUpdate()->find($message->aggregate_id);

        return $verification?->isPending() ? new KycPendingAdminNotification($verification) : null;
    }

    private function kycCreatorNotification(
        NotificationOutboxMessage $message,
        User $recipient,
    ): ?KycStatusChanged {
        $verification = $recipient->kycVerifications()->lockForUpdate()->find($message->aggregate_id);
        if (!$verification) {
            return null;
        }

        if ($message->event_type === NotificationEventType::KycSubmitted) {
            return new KycStatusChanged(KycVerification::STATUS_PENDING);
        }

        return $verification->isPending()
            ? null
            : new KycStatusChanged($verification->status, $verification->rejection_reason);
    }

    private function payoutAccountNotification(
        NotificationOutboxMessage $message,
        User $recipient,
    ): ?PayoutAccountChanged {
        $transition = PayoutAccountTransition::query()
            ->where('creator_id', $recipient->id)
            ->find($message->aggregate_id);
        if (!$transition) {
            return null;
        }

        $id = DigitalProductPayoutMethod::query()
            ->whereKey($transition->payout_method_id)
            ->where('creator_id', $recipient->id)
            ->lockForUpdate()
            ->value('id');

        return $id !== null ? new PayoutAccountChanged($transition->change) : null;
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
        return $this->dueMessages()->lockForUpdate()->find($id);
    }

    private function dueMessages(): Builder
    {
        return NotificationOutboxMessage::query()
            ->where(fn (Builder $query) => $query->whereNull('processed_at')->orWhere('broadcast_pending', true))
            ->where('available_at', '<=', now());
    }

    private function productBatchNotification(
        NotificationOutboxMessage $message,
        User $recipient,
    ): ProductModerationSummaryNotification|ProductModerationNotification|null {
        $reviews = DigitalProductReviewEvent::query()->whereKey($message->review_ids ?? [])->orderBy('id')->get();
        $ownedIds = DigitalProduct::query()
            ->whereKey($reviews->pluck('digital_product_id')->all())
            ->where('user_id', $recipient->id)
            ->orderBy('id')
            ->lockForUpdate()
            ->pluck('id')
            ->all();
        $owned = $reviews->filter(fn (DigitalProductReviewEvent $review) =>
            ($review->notification_snapshot['creator_id'] ?? null) === $recipient->id
            && in_array($review->digital_product_id, $ownedIds, true));

        return match ($owned->count()) {
            0 => null,
            1 => ProductModerationNotification::fromReview($owned->first()),
            default => ProductModerationSummaryNotification::fromReviews($owned),
        };
    }
}
