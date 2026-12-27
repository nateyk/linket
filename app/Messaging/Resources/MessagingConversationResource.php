<?php

namespace App\Messaging\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MessagingConversationResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'store' => [
                'id' => $this->store?->id,
                'name' => $this->store?->name,
                'back_half' => $this->store?->back_half,
            ],
            'customer' => [
                'id' => $this->customer?->id,
                'name' => $this->customer?->name,
                'image' => $this->customer?->image,
            ],
            'creator' => [
                'id' => $this->creator?->id,
                'name' => $this->creator?->name,
                'image' => $this->creator?->image,
            ],
            'unread_count' => (int) (($request->user()?->id === $this->customer_id)
                ? $this->customer_unread_count
                : $this->creator_unread_count),
            'last_message_at' => $this->last_message_at?->toIso8601String(),
            'last_message' => $this->whenLoaded(
                'latestMessage',
                fn () => new MessagingMessageResource($this->latestMessage),
            ),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
