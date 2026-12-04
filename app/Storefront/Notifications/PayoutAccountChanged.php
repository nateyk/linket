<?php

namespace App\Storefront\Notifications;

use App\Models\User;
use App\Storefront\Models\PayoutAccountTransition;
use Illuminate\Notifications\Notification;

final class PayoutAccountChanged extends Notification
{
    public function __construct(private readonly string $change) {}

    public function toDatabase(User $recipient): array
    {
        [$title, $detail] = match ($this->change) {
            PayoutAccountTransition::ADDED => [
                __('Your payout account was added.'),
                __('It is pending review.'),
            ],
            PayoutAccountTransition::UPDATED => [
                __('Your payout account was updated.'),
                __('The updated account is pending review.'),
            ],
            PayoutAccountTransition::APPROVED => [
                __('Your payout account has been approved.'),
                __('Check your withdrawal eligibility in Linket.'),
            ],
            PayoutAccountTransition::REJECTED => [
                __('Your payout account needs changes.'),
                __('Open your payout accounts to review and update it.'),
            ],
            PayoutAccountTransition::DEACTIVATED => [
                __('Your payout account was deactivated.'),
                __('Check your active accounts in Linket.'),
            ],
        };

        return [
            'mainAction' => ['label' => __('View payout accounts'), 'action' => '/account-settings/receiving-accounts'],
            'lines' => [
                ['type' => 'primary', 'content' => $title],
                ['type' => 'secondary', 'content' => $detail],
            ],
        ];
    }
}
