<?php

namespace App\Notifications;

use App\Conversations\Agent\Notifications\Ticketing\ConversationCreatedNotif;
use App\Conversations\Models\Conversation;

use App\Models\User;
use App\Payments\Models\PaymentTransaction;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DigitalProductPayoutMethod;
use App\Storefront\Models\DigitalProductReviewEvent;
use App\Storefront\Models\PayoutAccountTransition;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Models\StorefrontPaymentDispute;
use App\Storefront\Models\StorefrontPayoutIntent;

final class AdminActionNotifications
{
    public function forRecipient(NotificationOutboxMessage $message, User $recipient): ?AdminActionNotification
    {
        if (!$recipient->can('admin.access')) {
            return null;
        }

        $id = $message->aggregate_id;

        return match ($message->event_type) {
            NotificationEventType::AdminProductReviewRequested => $this->product($id),
            NotificationEventType::AdminPayoutAccountReviewRequested => $this->payoutAccount($id),
            NotificationEventType::AdminWithdrawalRequested => $this->withdrawal($id),
            NotificationEventType::AdminWithdrawalUncertain => $this->uncertainWithdrawal($id),
            NotificationEventType::AdminPaymentDisputeOpened => $this->dispute($id),
            NotificationEventType::AdminTransactionMismatch => $this->transactionMismatch($id),
            NotificationEventType::AdminPaymentAttemptMismatch => $this->paymentAttemptMismatch($id),
            NotificationEventType::AdminSupportTicketOpened => $this->support($id, $recipient),
            NotificationEventType::AdminIncidentOpened => AdminOperationalIncident::notification($id, recovered: false),
            NotificationEventType::AdminIncidentRecovered => AdminOperationalIncident::notification($id, recovered: true),
            default => null,
        };
    }

    public static function latestCreatorReview(DigitalProduct $product): ?int
    {
        return $product->reviewEvents()
            ->where('actor_role', 'creator')
            ->where(fn ($query) => $query
                ->where(fn ($submission) => $submission
                    ->whereIn('event', ['submitted', 'update_submitted'])
                    ->where('to_status', 'pending_approval'))
                ->orWhere('meta->review_requested', true))
            ->latest('id')
            ->lockForUpdate()
            ->value('id');
    }

    private function product(int $id): ?AdminActionNotification
    {
        $review = DigitalProductReviewEvent::query()->find($id);
        $product = $review?->product()->lockForUpdate()->first();
        if (!$product || !$this->matchesCurrentReview($product, $review)) {
            return null;
        }

        $message = $product->isCourse()
            ? __('Course ready for review.')
            : __('Product ready for review.');

        return new AdminActionNotification($message, "/admin/items/{$product->id}", __('Review item'));
    }

    private function matchesCurrentReview(DigitalProduct $product, DigitalProductReviewEvent $review): bool
    {
        $pending = $review->event === 'updated'
            ? $product->hasPendingUpdate()
            : $product->status === 'pending_approval';
        if (!$pending || self::latestCreatorReview($product) !== $review->id) {
            return false;
        }

        return $product->reviewEvents()->where('id', '>', $review->id)
            ->where('actor_role', 'admin')->lockForUpdate()->first(['id']) === null;
    }

    private function payoutAccount(int $id): ?AdminActionNotification
    {
        $transition = PayoutAccountTransition::query()->find($id);
        $account = $transition ? DigitalProductPayoutMethod::query()
            ->lockForUpdate()->find($transition->payout_method_id) : null;
        if (!$account?->is_active || $account->status !== DigitalProductPayoutMethod::STATUS_PENDING) {
            return null;
        }

        $latest = PayoutAccountTransition::query()->where('payout_method_id', $account->id)
            ->latest('id')->lockForUpdate()->value('id');
        if ($latest !== $id) {
            return null;
        }

        return new AdminActionNotification(
            __('Payout account ready for review.'),
            "/admin/payout-accounts?account={$account->id}",
            __('Review account'),
        );
    }

    private function support(int $id, User $recipient): ?AdminActionNotification
    {
        $ticket = Conversation::query()->where('type', 'ticket')->whereNull('support_owner_id')->find($id);
        $subscribed = User::query()->whereKey($recipient->id)
            ->whereNeedsNotificationFor(ConversationCreatedNotif::NOTIF_ID)->exists();
        if (!$ticket || !$subscribed || !$recipient->can('update', $ticket)) {
            return null;
        }

        return new AdminActionNotification(
            __('A platform support ticket needs review.'),
            "/agent/conversations/{$id}",
            __('View ticket'),
        );
    }

    private function dispute(int $id): ?AdminActionNotification
    {
        $dispute = StorefrontPaymentDispute::query()->lockForUpdate()->find($id);
        if (!$dispute || !in_array($dispute->lifecycle_status, StorefrontPaymentDispute::ACTIVE_STATUSES, true)) {
            return null;
        }

        return new AdminActionNotification(
            __('Payment dispute requires review.'),
            '/admin/financial/payment-activity?dispute='.rawurlencode($dispute->uuid),
            __('Review dispute'),
        );
    }

    private function transactionMismatch(int $id): ?AdminActionNotification
    {
        $payment = PaymentTransaction::query()->lockForUpdate()->find($id);
        if ($payment?->status !== 'failed') {
            return null;
        }

        return $this->paymentMismatch('/admin/financial/payment-activity?search='.rawurlencode($payment->tx_ref));
    }

    private function paymentAttemptMismatch(int $id): ?AdminActionNotification
    {
        $attempt = StorefrontPaymentAttempt::query()->lockForUpdate()->find($id);
        if ($attempt?->status !== StorefrontPaymentAttempt::STATUS_FAILED) {
            return null;
        }

        return $this->paymentMismatch("/admin/financial/payment-activity?attempt={$id}");
    }

    private function paymentMismatch(string $action): AdminActionNotification
    {
        return new AdminActionNotification(
            __('A successful Chapa payment response did not match the expected payment details.'),
            $action,
            __('Review payment'),
            urgent: true,
        );
    }

    private function withdrawal(int $id): ?AdminActionNotification
    {
        $payout = PayoutRequest::query()->lockForUpdate()->find($id, ['id', 'status']);
        if ($payout?->status !== 'requested') {
            return null;
        }

        return new AdminActionNotification(
            __('Withdrawal requested.'),
            "/admin/withdrawals/{$id}/review",
            __('Review withdrawal'),
        );
    }

    private function uncertainWithdrawal(int $id): ?AdminActionNotification
    {
        $intent = StorefrontPayoutIntent::query()->where('payout_request_id', $id)
            ->latest('id')->lockForUpdate()->first();
        if ($intent?->status !== StorefrontPayoutIntent::STATUS_SUBMITTED || !$intent->last_error) {
            return null;
        }
        $payout = $intent->payoutRequest()->lockForUpdate()->first(['id', 'status']);
        if ($payout?->status !== 'processing') {
            return null;
        }

        return new AdminActionNotification(
            __('Transfer submission is unconfirmed. Verify the existing reference before taking further action.'),
            "/admin/withdrawals/{$id}/review",
            __('Review transfer'),
            urgent: true,
        );
    }
}
