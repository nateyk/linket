<?php

namespace App\TelegramAccess\Identity;

/** Interpret a message only after a dedicated access webhook authenticates it. */
final class PrivateTelegramSender
{
    public static function idFromMessage(array $message): ?int
    {
        $user = data_get($message, 'from');
        $chat = data_get($message, 'chat');
        if (!is_array($user) || !is_array($chat)) {
            return null;
        }
        if (($chat['type'] ?? null) !== 'private' || ($user['is_bot'] ?? null) !== false) {
            return null;
        }

        $id = $user['id'] ?? null;

        return is_int($id) && $id > 0 && $id === ($chat['id'] ?? null) ? $id : null;
    }
}
