<?php

namespace App\TelegramAccess\Membership;

enum MembershipAuthority: string
{
    case Pending = 'pending';
    case Verified = 'verified';
    case External = 'external';
}
