<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\Notification;

final class AdminActionNotification extends Notification
{
    public function __construct(
        private readonly string $message,
        private readonly string $action,
        private readonly string $label,
        private readonly bool $urgent = false,
    ) {}

    public function toDatabase(User $recipient): array
    {
        return [
            'warning' => $this->urgent,
            'mainAction' => ['action' => $this->action, 'label' => $this->label],
            'lines' => [
                ['content' => e($this->message), 'type' => 'primary', 'icon' => 'notifications'],
                ...($this->urgent ? [['content' => e(__('Needs attention')), 'type' => 'secondary']] : []),
            ],
        ];
    }
}
