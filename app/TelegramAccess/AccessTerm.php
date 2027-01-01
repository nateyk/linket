<?php

namespace App\TelegramAccess;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

enum AccessTerm: int
{
    case Lifetime = 0;
    case SevenDays = 7;
    case ThirtyDays = 30;
    case NinetyDays = 90;
    case OneYear = 365;

    public function expiresFrom(CarbonInterface $startsAt): ?CarbonImmutable
    {
        return $this === self::Lifetime
            ? null
            : CarbonImmutable::instance($startsAt)->utc()->addDays($this->value);
    }
}
