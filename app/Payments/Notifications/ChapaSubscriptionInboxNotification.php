<?php

namespace App\Payments\Notifications;

use App\Models\User;
use App\Payments\Models\ChapaSubscriptionNotice;
use Illuminate\Notifications\Notification;

final class ChapaSubscriptionInboxNotification extends Notification
{
    public function __construct(private readonly ChapaSubscriptionNotice $notice) {}

    public static function forRecipient(int $id, User $recipient): ?self
    {
        $notice = ChapaSubscriptionNotice::query()->find($id);

        return $notice?->canDeliverTo($recipient) ? new self($notice) : null;
    }

    public function toDatabase(User $recipient): array
    {
        $title = match ($this->notice->event) {
            'activated' => __('Your Linket Pro subscription is active.'),
            'renewed' => __('Your Linket Pro subscription was renewed.'),
            'past_due' => __('Your Linket Pro renewal is past due.'),
            'expired' => __('Your Linket Pro subscription has expired.'),
            default => __('Your subscription renews in :days day(s).', [
                'days' => array_search($this->notice->event, ChapaSubscriptionNotice::REMINDERS, true),
            ]),
        };

        return [
            'lines' => [['content' => $title, 'type' => 'primary']],
            'mainAction' => ['label' => __('Open Billing'), 'action' => '/account-settings/billing'],
        ];
    }
}
