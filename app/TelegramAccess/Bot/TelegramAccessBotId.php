<?php

namespace App\TelegramAccess\Bot;

final class TelegramAccessBotId
{
    public static function configured(): ?int
    {
        return preg_match('/\A([0-9]{5,16}):[A-Za-z0-9_-]{20,100}\z/D', (string) config('telegram-access.bot_token'), $matches)
            ? (int) $matches[1] : null;
    }
}
