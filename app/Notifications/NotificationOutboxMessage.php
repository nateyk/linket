<?php

namespace App\Notifications;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class NotificationOutboxMessage extends Model
{
    use HasUuids;

    protected $table = 'notification_outbox';

    protected $fillable = [
        'event_type',
        'aggregate_id',
        'recipient_id',
        'available_at',
        'review_ids',
    ];

    protected function casts(): array
    {
        return [
            'event_type' => NotificationEventType::class,
            'available_at' => 'datetime',
            'processed_at' => 'datetime',
            'review_ids' => 'array',
            'broadcast_pending' => 'boolean',
        ];
    }
}
