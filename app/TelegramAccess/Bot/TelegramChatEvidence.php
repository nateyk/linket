<?php

namespace App\TelegramAccess\Bot;

/** Provider evidence is transient; no private invite URLs or raw responses stored. */
final readonly class TelegramChatEvidence
{
    public function __construct(
        public int $chatId,
        public string $chatType,
        public int $ownerTelegramId,
    ) {}
}
