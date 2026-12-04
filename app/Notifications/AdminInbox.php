<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Notifications\DatabaseNotification;

class AdminInbox
{
    public function record(NotificationEventType $type, int $id): void
    {
        $outbox = app(NotificationOutbox::class);
        foreach (User::query()->whereHasPermission('admin.access')->pluck('users.id') as $reviewerId) {
            $outbox->record($type, $id, $reviewerId);
        }
    }

    public function resolve(NotificationEventType $type, int $id): void
    {
        DatabaseNotification::query()->whereNull('read_at')
            ->whereIn('id', NotificationOutboxMessage::query()
                ->where('event_type', $type->value)
                ->where('aggregate_id', $id)
                ->select('id'))
            ->update(['read_at' => now()]);
    }
}
