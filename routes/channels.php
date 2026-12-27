<?php

/*
|--------------------------------------------------------------------------
| Broadcast Channels
|--------------------------------------------------------------------------
|
| Here you may register all of the event broadcasting channels that your
| application supports. The given channel authorization callbacks are
| used to check if an authenticated user can listen to the channel.
|
*/

Broadcast::channel('App.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

// Laravel's default notifiable channel name if receivesBroadcastNotificationsOn is absent.
Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (int) $user->id === (int) $id;
});

Broadcast::channel('messaging.conversations.{conversation}', function ($user, $conversation) {
    $model = \App\Messaging\Models\MessagingConversation::query()->find($conversation);

    return $model
        && app(\App\Messaging\Services\MessagingService::class)->canAccess($user, $model);
});
