<?php

declare(strict_types=1);

namespace App\Storefront\Notifications;

use App\Notifications\NotificationEventType;
use App\Payments\Chapa\ChapaProfileMode;
use Illuminate\Notifications\Notification;
use LogicException;

final class CreatorFinanceNotification extends Notification
{
    public function __construct(private readonly NotificationEventType $event, private readonly array $details) {}

    public function toDatabase(object $notifiable): array
    {
        $mode = ChapaProfileMode::tryFrom((string) ($this->details['mode'] ?? ''));
        $title = $this->title();
        $body = $this->body($mode);
        if ($mode === ChapaProfileMode::Test) {
            $title = __('Test · no real funds · :title', ['title' => $title]);
        }
        $order = $this->details['order'] ?? null;

        return [
            'lines' => [
                ['type' => 'primary', 'content' => $title],
                ['type' => 'secondary', 'content' => $body],
            ],
            'mainAction' => [
                'label' => $order ? __('View order') : __('View withdrawals'),
                'action' => $order ? '/dashboard/orders?search='.rawurlencode($order) : '/dashboard/withdrawals',
            ],
        ];
    }

    private function title(): string
    {
        return match ($this->event) {
            NotificationEventType::ChapaSaleVerified => __('Chapa sale verified'),
            NotificationEventType::ChapaRefundRecorded => $this->details['fully_refunded'] ? __('Order fully refunded') : __('Partial refund recorded'),
            NotificationEventType::WithdrawalRequested => __('Withdrawal requested'),
            NotificationEventType::WithdrawalApproved => __('Withdrawal approved'),
            NotificationEventType::WithdrawalPending => __('Withdrawal pending settlement'),
            NotificationEventType::WithdrawalUncertain => __('Withdrawal awaiting verification'),
            NotificationEventType::WithdrawalSettled => __('Withdrawal settled'),
            NotificationEventType::WithdrawalFailed => __('Withdrawal transfer unsuccessful'),
            NotificationEventType::WithdrawalRejected => __('Withdrawal request rejected'),
            NotificationEventType::WithdrawalCancelled => __('Withdrawal request cancelled'),
            default => throw new LogicException('Unsupported creator finance notification.'),
        };
    }

    private function body(?ChapaProfileMode $mode): string
    {
        return match ($this->event) {
            NotificationEventType::ChapaSaleVerified => __('Gross :gross · Platform fee :fee · Creator earnings :net. Availability is subject to clearing.', [
                'gross' => $this->amount('amount'),
                'fee' => $this->amount('fee'),
                'net' => $this->amount('earnings'),
            ]),
            NotificationEventType::ChapaRefundRecorded => __('Refund :amount · Creator earnings reversed :net.', [
                'amount' => $this->amount('amount'),
                'net' => $this->amount('earnings'),
            ]),
            NotificationEventType::WithdrawalRequested => __('Your request was recorded and funds were reserved for review.'),
            NotificationEventType::WithdrawalApproved => __('Your request was approved for transfer.'),
            NotificationEventType::WithdrawalPending => __('The provider is processing the transfer. Settlement is pending.'),
            NotificationEventType::WithdrawalUncertain => __('The transfer response was inconclusive. Check this withdrawal for the latest verification status.'),
            NotificationEventType::WithdrawalSettled => $mode
                ? __('Settlement confirmed for :amount.', ['amount' => $this->amount('amount')])
                : __('Settlement was recorded. See the withdrawal record for details.'),
            NotificationEventType::WithdrawalFailed => __('The provider did not complete this transfer. See the withdrawal record for details.'),
            NotificationEventType::WithdrawalRejected => __('The request was declined during review.'),
            NotificationEventType::WithdrawalCancelled => __('The request was cancelled.'),
            default => throw new LogicException('Unsupported creator finance notification.'),
        };
    }

    private function amount(string $field): string
    {
        $cents = (int) $this->details[$field];
        return intdiv($cents, 100).'.'.str_pad((string) ($cents % 100), 2, '0', STR_PAD_LEFT).' '.$this->details['currency'];
    }
}
