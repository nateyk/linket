<?php

namespace App\TelegramAccess\Membership;

use App\TelegramAccess\Bot\TelegramAccessBotReader;

final class TelegramMembershipPresence
{
    public function __construct(private readonly TelegramAccessBotReader $reader) {}

    public function check(MembershipContext $context): TelegramMemberStatus
    {
        return TelegramMemberStatus::fromEvidence(
            $this->reader->member($context->telegramChatId, $context->telegramUserId),
            $context->telegramUserId,
        );
    }
}
