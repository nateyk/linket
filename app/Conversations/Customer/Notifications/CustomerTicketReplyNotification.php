<?php

namespace App\Conversations\Customer\Notifications;

use App\Conversations\Models\Conversation;
use App\Conversations\Models\ConversationItem;
use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use Illuminate\Notifications\Notification;

final class CustomerTicketReplyNotification extends Notification
{
    public function __construct(private readonly int $ticketId) {}

    public static function record(Conversation $ticket, ConversationItem $message): void
    {
        if ($ticket->type !== 'ticket' || $message->type !== 'message') {
            return;
        }
        if (!$ticket->user_id || $ticket->user_id === $message->user_id) {
            return;
        }

        app(NotificationOutbox::class)->record(NotificationEventType::CustomerTicketReply, $message->id, (int) $ticket->user_id);
    }

    public static function forRecipient(int $messageId, User $recipient): ?self
    {
        $message = ConversationItem::query()->whereKey($messageId)
            ->where('type', 'message')
            ->where('author', Conversation::AUTHOR_AGENT)
            ->whereHas('conversation', fn ($query) => $query->where('type', 'ticket')->where('user_id', $recipient->id))
            ->first(['id', 'conversation_id']);

        return $message ? new self($message->conversation_id) : null;
    }

    public function toDatabase(User $recipient): array
    {
        return [
            'lines' => [['content' => __('Support replied to your ticket.'), 'type' => 'primary']],
            'mainAction' => [
                'label' => __('View ticket'),
                'action' => '/hc/tickets/'.$this->ticketId,
            ],
        ];
    }
}
