<?php

namespace App\Notifications;

use App\Models\User;
use Illuminate\Broadcasting\PrivateChannel;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Notifications\Events\BroadcastNotificationCreated;
use Illuminate\Support\Facades\Broadcast;

final class NotificationInboxBroadcaster
{
    public function send(User $recipient, DatabaseNotification $notification): void
    {
        if (in_array(config('broadcasting.default'), [null, 'null', 'log'], true)) {
            return;
        }

        Broadcast::connection()->broadcast(
            [new PrivateChannel($recipient->receivesBroadcastNotificationsOn())],
            BroadcastNotificationCreated::class,
            [...$notification->data, 'id' => $notification->id, 'type' => $notification->type],
        );
    }
}
