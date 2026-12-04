<?php

namespace App\Kyc\Notifications;

use App\Kyc\Models\KycVerification;
use App\Models\User;
use Illuminate\Bus\Queueable;
use App\Mail\ReactEmailMailable;
use App\Mail\ReactEmailMessage;
use Illuminate\Notifications\Notification;

class KycStatusChanged extends Notification
{
    use Queueable;

    public function __construct(
        public string $status,
        public ?string $rejectionReason = null,
    ) {}

    public function via(User $notifiable): array
    {
        return ['mail'];
    }

    public function toDatabase(User $notifiable): array
    {
        [$title, $details] = match ($this->status) {
            KycVerification::STATUS_PENDING => [
                __('Your account verification was submitted.'),
                __('You can check the review status in your account settings.'),
            ],
            KycVerification::STATUS_APPROVED => [
                __('Your account verification has been approved.'),
                __('Check your payout eligibility in your account settings.'),
            ],
            KycVerification::STATUS_REJECTED => [
                __('Your account verification was rejected.'),
                e(__('Reason: :reason', ['reason' => $this->rejectionReason ?? __('No reason provided.')])),
            ],
        };

        return [
            'image' => $notifiable->image,
            'mainAction' => [
                'action' => url('/account-settings/verification'),
                'label' => __('View'),
            ],
            'lines' => [
                [
                    'content' => $title,
                    'type' => 'primary',
                ],
                ['content' => $details, 'type' => 'secondary'],
            ],
        ];
    }

    public function toMail(User $notifiable): ReactEmailMailable
    {
        $heading = __('Hi :name!', ['name' => $notifiable->name]);
        $action = __('Go to verification');
        $url = url('/account-settings/verification');

        if ($this->status === 'approved') {
            return ReactEmailMessage::toNotifiable(
                $notifiable,
                __('Verification approved'),
                __('Your account verification has been approved.'),
                $heading,
                [
                    __('Your account has been successfully verified.'),
                    __('Check your payout eligibility in your account settings.'),
                ],
                $action,
                $url,
            );
        }

        return ReactEmailMessage::toNotifiable(
            $notifiable,
            __('Verification rejected'),
            __('Your account verification was rejected.'),
            $heading,
            [
                __('Your account verification was rejected.'),
                __('Reason: :reason', [
                    'reason' => $this->rejectionReason ?? __('No reason provided.'),
                ]),
                __('You can submit a new verification request from your account settings.'),
            ],
            $action,
            $url,
        );
    }
}
