<?php

namespace App\Messaging\Notifications;

use App\Messaging\Models\MessagingConversation;
use Illuminate\Notifications\Notification;

final class MessagingMessageReceivedNotification extends Notification
{
    public function __construct(private readonly int $conversationId) {}

    public function via(object $notifiable): array
    {
        return ['database'];
    }

    public function toDatabase(object $notifiable): array
    {
        $isCreator = (int) $notifiable->id === (int) MessagingConversation::query()
            ->whereKey($this->conversationId)
            ->value('creator_id');

        return [
            'lines' => [[
                'content' => __('You have a new private message.'),
                'type' => 'primary',
            ]],
            'mainAction' => [
                'label' => __('View message'),
                'action' => ($isCreator ? '/dashboard/messages/' : '/myportal/messages/').$this->conversationId,
            ],
        ];
    }
}
