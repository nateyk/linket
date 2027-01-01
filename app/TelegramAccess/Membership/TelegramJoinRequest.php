<?php

namespace App\TelegramAccess\Membership;

final readonly class TelegramJoinRequest
{
    public function __construct(public int $chatId, public int $telegramUserId, public string $inviteLink) {}

    public static function fromUpdate(array $request): ?self
    {
        $chatId = data_get($request, 'chat.id');
        $userId = data_get($request, 'from.id');
        $link = data_get($request, 'invite_link.invite_link');
        if (!self::validIdentity($chatId, $userId, data_get($request, 'from.is_bot'))) {
            return null;
        }
        if (!is_string($link) || data_get($request, 'invite_link.creates_join_request') !== true) {
            return null;
        }

        return new self($chatId, $userId, $link);
    }

    private static function validIdentity(mixed $chatId, mixed $userId, mixed $isBot): bool
    {
        return is_int($chatId) && $chatId < 0 && is_int($userId) && $userId > 0 && $isBot === false;
    }
}
