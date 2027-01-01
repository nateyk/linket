<?php

namespace App\TelegramAccess\Membership;

final readonly class MembershipContext
{
    public int $identityId;
    public int $telegramUserId;
    public int $chatRecordId;
    public int $telegramChatId;
    public string $chatType;
    public bool $connected;

    public function __construct(public int $buyerId, object $identity, object $chat)
    {
        $this->identityId = (int) $identity->id;
        $this->telegramUserId = (int) $identity->telegram_user_id;
        $this->chatRecordId = (int) $chat->id;
        $this->telegramChatId = (int) $chat->telegram_chat_id;
        $this->chatType = (string) $chat->chat_type;
        $this->connected = $chat->verified_at !== null && $chat->disconnected_at === null
            && $chat->telegram_owner_user_id !== null;
    }

    public function lockKey(): string
    {
        return 'telegram-access:membership:' . $this->chatRecordId . ':' . $this->identityId;
    }
}
