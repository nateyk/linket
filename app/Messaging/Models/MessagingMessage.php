<?php

namespace App\Messaging\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Model;

class MessagingMessage extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'id' => 'integer',
        'conversation_id' => 'integer',
        'sender_id' => 'integer',
    ];

    public function conversation(): BelongsTo
    {
        return $this->belongsTo(MessagingConversation::class, 'conversation_id');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }
}
