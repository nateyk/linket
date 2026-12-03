<?php

namespace Common\Notifications;

use App\Models\User;
use Illuminate\Support\Facades\File;

final class NotificationPreferences
{
    public static function forUser(User $user): array
    {
        $config = File::getRequire(resource_path('defaults/notification-settings.php'));

        $config['subscriptions'] = collect($config['subscriptions'])
            ->map(function (array $group) use ($user): array {
                $group['subscriptions'] = array_values(array_filter(
                    $group['subscriptions'],
                    fn (array $subscription) => self::isAllowed($user, $subscription),
                ));

                return $group;
            })
            ->filter(fn (array $group) => $group['subscriptions'] !== [])
            ->values()
            ->all();

        return $config;
    }

    public static function ids(array $config): array
    {
        return collect($config['subscriptions'])
            ->flatMap(fn (array $group) => array_column($group['subscriptions'], 'notif_id'))
            ->all();
    }

    public static function channels(array $selected, array $allowed): array
    {
        return array_filter(
            array_intersect_key($selected, array_fill_keys($allowed, true)),
            'is_bool',
        );
    }

    private static function isAllowed(User $user, array $subscription): bool
    {
        if ($subscription['notif_id'] === 'W01' && !config('app.workspaces_integrated')) {
            return false;
        }

        if (($subscription['user_type'] ?? null) === 'agent' && !self::canReceiveAgentNotifications($user)) {
            return false;
        }

        return collect($subscription['permissions'] ?? [])
            ->every(fn (string $permission) => $user->hasPermission($permission));
    }

    private static function canReceiveAgentNotifications(User $user): bool
    {
        return match (true) {
            $user->type === 'admin', $user->isAgent() => true,
            default => $user->hasPermission('admin'),
        };
    }
}
