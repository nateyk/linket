<?php

namespace App\TelegramAccess;

final class TelegramAccessQaConfiguration
{
    public const ORIGIN = 'https://linket.agrigebeya.com';

    /** @param array{token: string, username: string, secret: string} $credentials */
    public static function build(string $origin, bool $requested, array $credentials): array
    {
        ['token' => $token, 'username' => $username, 'secret' => $secret] = $credentials;
        $enabled = $requested && rtrim(strtolower($origin), '/') === self::ORIGIN
            && self::validCredentials($token, $username, $secret);

        return [
            'qa_only' => $enabled,
            'commerce_enabled' => $enabled,
            'public_listing_enabled' => $enabled,
            'ui_enabled' => $enabled,
            'membership_enabled' => $enabled,
            'recovery_enabled' => $enabled,
            'webhook_enabled' => $enabled,
            'bot_token' => $enabled ? $token : null,
            'bot_username' => $enabled ? $username : null,
            'webhook_secret' => $enabled ? $secret : null,
            'webhook_url' => $enabled ? self::ORIGIN . '/integrations/telegram-access/webhook' : null,
        ];
    }

    private static function validCredentials(string $token, string $username, string $secret): bool
    {
        return preg_match('/\A[0-9]{5,16}:[A-Za-z0-9_-]{20,100}\z/D', $token) === 1
            && preg_match('/\A[A-Za-z][A-Za-z0-9_]{4,31}\z/D', $username) === 1
            && preg_match('/\A[A-Za-z0-9_-]{32,256}\z/D', $secret) === 1;
    }
}
