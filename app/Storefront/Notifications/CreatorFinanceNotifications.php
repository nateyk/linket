<?php

declare(strict_types=1);

namespace App\Storefront\Notifications;

use App\Models\User;
use App\Notifications\AdminInbox;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Notifications\NotificationOutboxMessage;
use App\Payments\Chapa\ChapaProfileMode;
use App\Storefront\Models\DigitalProductPaymentRefund;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Models\StorefrontPayoutIntent;

final class CreatorFinanceNotifications
{
    public const MODE_FIELD = '_linket_notification_mode';

    public function sale(StorefrontOrder $order, ?ChapaProfileMode $mode): void
    {
        if (!$mode) {
            return;
        }
        if ($order->gross_amount_cents <= 0 || !$order->creator_id) {
            return;
        }

        $this->record(NotificationEventType::ChapaSaleVerified, $order->id, $order->creator_id, [
            ...$this->orderDetails($order, $mode),
            'amount' => $order->gross_amount_cents,
            'fee' => $order->platform_fee_cents,
            'product_title' => $order->product?->title,
            'earnings' => $order->creator_earnings_cents,
        ]);
    }

    public function refund(StorefrontOrder $order, DigitalProductPaymentRefund $refund, bool $fullyRefunded): void
    {
        $mode = $this->verifiedOrderMode($order);
        if (!$mode || !$order->creator_id) {
            return;
        }

        $this->record(NotificationEventType::ChapaRefundRecorded, $refund->id, $order->creator_id, [
            ...$this->orderDetails($order, $mode),
            'amount' => $refund->amount_cents,
            'earnings' => $refund->creator_earnings_reversal_cents,
            'fully_refunded' => $fullyRefunded,
        ]);
    }

    public function withdrawal(PayoutRequest $payout, NotificationEventType $type, ?ChapaProfileMode $mode = null): void
    {
        $this->record($type, $payout->id, $payout->creator_id, [
            'mode' => $mode?->value,
            'currency' => $payout->currency,
            'amount' => $payout->amount_cents,
        ]);

        match ($type) {
            NotificationEventType::WithdrawalRequested => app(AdminInbox::class)->record(NotificationEventType::AdminWithdrawalRequested, $payout->id),
            NotificationEventType::WithdrawalUncertain => app(AdminInbox::class)->record(NotificationEventType::AdminWithdrawalUncertain, $payout->id),
            NotificationEventType::WithdrawalApproved,
            NotificationEventType::WithdrawalRejected,
            NotificationEventType::WithdrawalCancelled => app(AdminInbox::class)->resolve(NotificationEventType::AdminWithdrawalRequested, $payout->id),
            NotificationEventType::WithdrawalPending,
            NotificationEventType::WithdrawalSettled,
            NotificationEventType::WithdrawalFailed => app(AdminInbox::class)->resolve(NotificationEventType::AdminWithdrawalUncertain, $payout->id),
            default => null,
        };
    }

    public function forRecipient(NotificationOutboxMessage $message, User $recipient): ?CreatorFinanceNotification
    {
        $details = $message->financial_details;
        if ($details === null) {
            return null;
        }

        $ownsRecord = match ($message->event_type) {
            NotificationEventType::ChapaSaleVerified => $this->ownsOrder($recipient, $message->aggregate_id),
            NotificationEventType::ChapaRefundRecorded => $this->ownsRefund($recipient, $message->aggregate_id),
            default => $this->ownsWithdrawal($message, $recipient),
        };

        return $ownsRecord ? new CreatorFinanceNotification($message->event_type, $details) : null;
    }

    private function ownsWithdrawal(NotificationOutboxMessage $message, User $recipient): bool
    {
        $expected = match ($message->event_type) {
            NotificationEventType::WithdrawalPending => StorefrontPayoutIntent::STATUS_PROVIDER_PENDING,
            NotificationEventType::WithdrawalUncertain => StorefrontPayoutIntent::STATUS_SUBMITTED,
            default => null,
        };
        if ($expected !== null) {
            $intent = StorefrontPayoutIntent::query()->where('payout_request_id', $message->aggregate_id)
                ->lockForUpdate()->first(['status']);
            if ($intent?->status !== $expected) {
                return false;
            }
        }

        $payout = PayoutRequest::query()
            ->where('creator_id', $recipient->id)
            ->lockForUpdate()
            ->find($message->aggregate_id, ['id', 'status']);

        return $expected === null ? $payout !== null : $payout?->status === 'processing';
    }

    private function verifiedOrderMode(StorefrontOrder $order): ?ChapaProfileMode
    {
        if (!$order->chapa_tx_ref) {
            return null;
        }

        $attempt = $order->paymentAttempts()
            ->where('merchant_reference', $order->chapa_tx_ref)
            ->where('status', StorefrontPaymentAttempt::STATUS_SUCCESSFUL)
            ->first();

        $verification = $attempt?->verification_data ?? [];
        $mode = $verification[self::MODE_FIELD] ?? $verification['mode'] ?? '';

        return is_string($mode) ? ChapaProfileMode::tryFrom(strtolower($mode)) : null;
    }

    private function ownsRefund(User $recipient, int $refundId): bool
    {
        $refund = DigitalProductPaymentRefund::query()->find($refundId, ['id', 'storefront_order_id', 'status']);
        if (!$refund || $refund->status !== DigitalProductPaymentRefund::STATUS_COMPLETED) {
            return false;
        }

        return $this->ownsOrder($recipient, (int) $refund->storefront_order_id);
    }

    private function ownsOrder(User $recipient, int $orderId): bool
    {
        return StorefrontOrder::query()
            ->where('creator_id', $recipient->id)
            ->where('payment_gateway', 'chapa')
            ->lockForUpdate()
            ->find($orderId, ['id']) !== null;
    }

    private function orderDetails(StorefrontOrder $order, ChapaProfileMode $mode): array
    {
        return [
            'mode' => $mode->value,
            'currency' => $order->currency,
            'order' => $order->uuid,
        ];
    }

    private function record(NotificationEventType $type, int $id, int $creatorId, array $details): void
    {
        app(NotificationOutbox::class)->record($type, $id, $creatorId, financialDetails: $details);
    }
}
