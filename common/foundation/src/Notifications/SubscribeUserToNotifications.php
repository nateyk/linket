<?php

namespace Common\Notifications;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class SubscribeUserToNotifications
{
    public function execute(User $user, ?array $notificationIds)
    {
        DB::transaction(function () use ($user, $notificationIds): void {
            $user = User::query()->lockForUpdate()->findOrFail($user->id);
            $config = NotificationPreferences::forUser($user);
            $allowedIds = NotificationPreferences::ids($config);
            $ids = array_intersect($allowedIds, $notificationIds ?? $allowedIds);
            $channels = array_fill_keys($config['available_channels'], true);

            foreach ($ids as $id) {
                $user->notificationSubscriptions()->firstOrCreate(
                    ['notif_id' => $id],
                    ['channels' => $channels],
                );
            }
        });
    }
}
