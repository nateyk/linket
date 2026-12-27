<?php

namespace App\Messaging\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class MessagingMessageResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'client_id' => $this->client_id,
            'body' => $this->body,
            'sender' => [
                'id' => $this->sender?->id,
                'name' => $this->sender?->name,
                'image' => $this->sender?->image,
            ],
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
