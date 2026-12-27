<?php

namespace App\Messaging\Events;

use App\Messaging\Models\MessagingMessage;
use Illuminate\Broadcasting\InteractsWithSockets;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Contracts\Broadcasting\ShouldBroadcast;
use Illuminate\Contracts\Events\ShouldDispatchAfterCommit;
use Illuminate\Foundation\Events\Dispatchable;
use Illuminate\Queue\SerializesModels;

class MessagingMessageCreated implements ShouldBroadcast, ShouldDispatchAfterCommit
{
    use Dispatchable, InteractsWithSockets, SerializesModels;

    public function __construct(public MessagingMessage $message)
    {
    }

    public function broadcastOn(): array
    {
        return [new PrivateChannel('messaging.conversations.'.$this->message->conversation_id)];
    }

    public function broadcastAs(): string
    {
        return 'message.created';
    }

    public function broadcastWith(): array
    {
        $this->message->loadMissing('sender');

        return [
            'id' => $this->message->id,
            'client_id' => $this->message->client_id,
            'conversation_id' => $this->message->conversation_id,
            'body' => $this->message->body,
            'sender' => [
                'id' => $this->message->sender?->id,
                'name' => $this->message->sender?->name,
                'image' => $this->message->sender?->image,
            ],
            'created_at' => $this->message->created_at?->toIso8601String(),
        ];
    }
}
