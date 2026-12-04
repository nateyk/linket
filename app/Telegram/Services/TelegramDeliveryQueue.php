<?php

namespace App\Telegram\Services;

use App\Models\User;
use App\Notifications\NotificationOutboxMessage;
use App\Payments\Chapa\ChapaProfileMode;
use App\Telegram\Models\TelegramConnection;
use App\Telegram\Models\TelegramDelivery;
use App\Telegram\Support\TelegramEventCategory;
use App\Telegram\Support\TelegramNotificationPreferences;

final class TelegramDeliveryQueue
{
    public static function record(NotificationOutboxMessage $event, User $recipient): bool
    {
        $connection = $recipient->telegramConnection()->first();
        if (!self::accepts($event, $recipient, $connection) || !$connection->generation) {
            return false;
        }

        // A queued event must never follow a user to a newly linked chat.
        if ($connection->connected_at->gt($event->created_at)) {
            return false;
        }

        TelegramDelivery::query()->createOrFirst(
            ['event_id' => $event->id],
            ['connection_generation' => $connection->generation, 'available_at' => now()],
        );

        return true;
    }

    public static function accepts(
        NotificationOutboxMessage $event,
        User $recipient,
        ?TelegramConnection $connection,
    ): bool {
        $key = TelegramEventCategory::for($event->event_type);

        return $key !== null && ($event->financial_details['mode'] ?? null) !== ChapaProfileMode::Test->value
            && $connection?->isPrivateChat()
            && $connection->notifications_enabled
            && $connection->delivery_blocked_at === null
            && TelegramNotificationPreferences::allowed($recipient, $key)
            && TelegramNotificationPreferences::enabled($connection->notification_preferences, $key);
    }
}
