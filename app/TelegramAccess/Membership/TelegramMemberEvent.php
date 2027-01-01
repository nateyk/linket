<?php

namespace App\TelegramAccess\Membership;

use App\TelegramAccess\Bot\TelegramAccessBotId;
use Carbon\CarbonImmutable;

final readonly class TelegramMemberEvent
{
    public function __construct(
        public int $chatId, public int $telegramUserId, public int $botId,
        public CarbonImmutable $eventAt, public array $transition,
    ) {}

    public static function fromUpdate(array $payload): ?self
    {
        $chat = data_get($payload, 'chat.id');
        $user = data_get($payload, 'new_chat_member.user.id');
        $date = $payload['date'] ?? null;
        $botId = TelegramAccessBotId::configured();
        if ($botId === null) {
            return null;
        }
        if (!self::validIdentity($payload, $chat, $user)) {
            return null;
        }
        if (!self::validDate($date)) {
            return null;
        }

        return new self($chat, $user, $botId, CarbonImmutable::createFromTimestampUTC($date), [
            'old_status' => TelegramMemberStatus::fromEvidence($payload['old_chat_member'], $user)->value,
            'new_status' => TelegramMemberStatus::fromEvidence($payload['new_chat_member'], $user)->value,
            'performed_by_access_bot' => data_get($payload, 'from.id') === $botId && data_get($payload, 'from.is_bot') === true,
        ]);
    }

    private static function validIdentity(array $payload, mixed $chat, mixed $user): bool
    {
        return is_int($chat) && $chat < 0 && is_int($user) && $user > 0
            && data_get($payload, 'old_chat_member.user.id') === $user
            && data_get($payload, 'new_chat_member.user.is_bot') === false;
    }

    private static function validDate(mixed $date): bool
    {
        return is_int($date) && $date > 0 && $date <= now()->addMinute()->timestamp;
    }
}
