<?php

namespace App\TelegramAccess\Membership;

final readonly class MembershipContext
{
    public function __construct(
        public int $buyerId,
        public int $identityId,
        public int $telegramUserId,
        public int $chatRecordId,
        public int $telegramChatId,
        public string $chatType,
        public bool $connected,
    ) {}

    public function lockKey(): string
    {
        return 'telegram-access:membership:' . $this->chatRecordId . ':' . $this->identityId;
    }
}
