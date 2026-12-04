<?php

namespace App\Telegram\Models;

use App\Notifications\NotificationOutboxMessage;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class TelegramDelivery extends Model
{
    protected $primaryKey = 'event_id';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $guarded = [];

    protected $casts = ['available_at' => 'datetime', 'attempts' => 'integer'];

    public function event(): BelongsTo
    {
        return $this->belongsTo(NotificationOutboxMessage::class, 'event_id');
    }
}
