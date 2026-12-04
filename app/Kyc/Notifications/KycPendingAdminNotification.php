<?php

namespace App\Kyc\Notifications;

use App\Kyc\Models\KycVerification;
use App\Models\User;
use Illuminate\Bus\Queueable;
use Illuminate\Notifications\Notification;

class KycPendingAdminNotification extends Notification
{
    use Queueable;

    public function __construct(public KycVerification $kycVerification)
    {
    }

    public function via(User $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(User $notifiable): array
    {
        return [
            'mainAction' => [
                'action' => "/admin/kyc-verifications?verification={$this->kycVerification->id}",
                'label' => __('Review'),
            ],
            'lines' => [
                [
                    'content' => e(__('Identity verification ready for review.')),
                    'icon' => 'kyc',
                    'type' => 'primary',
                ],
            ],
        ];
    }
}
