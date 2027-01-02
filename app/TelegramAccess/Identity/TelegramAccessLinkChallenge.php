<?php

namespace App\TelegramAccess\Identity;

use Carbon\CarbonInterface;

/** Plain token exists only in the response that opens the access bot. */
final readonly class TelegramAccessLinkChallenge
{
    public function __construct(
        public string $id,
        public string $token,
        public CarbonInterface $expiresAt,
    ) {}
}
