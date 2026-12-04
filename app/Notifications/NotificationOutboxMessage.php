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
        'financial_details',
    ];

    protected function casts(): array
    {
        return [
            'event_type' => NotificationEventType::class,
            'available_at' => 'datetime',
            'processed_at' => 'datetime',
            'review_ids' => 'array',
            'financial_details' => 'array',
            'broadcast_pending' => 'boolean',
        ];
    }
}
