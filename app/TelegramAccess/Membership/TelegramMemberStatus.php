<?php

namespace App\TelegramAccess\Membership;

use DomainException;

enum TelegramMemberStatus: string
{
    case Member = 'member';
    case Administrative = 'administrative';
    case Left = 'left';
    case Banned = 'kicked';
    case Unknown = 'unknown';

    public static function fromEvidence(array $evidence, int $expectedUserId): self
    {
        throw_unless(data_get($evidence, 'user.id') === $expectedUserId, DomainException::class, 'Telegram membership identity did not match.');

        return match ($evidence['status'] ?? null) {
            'member' => self::Member,
            'restricted' => ($evidence['is_member'] ?? null) === true ? self::Member : self::Unknown,
            'creator', 'administrator' => self::Administrative,
            'left' => self::Left,
            'kicked' => self::Banned,
            default => self::Unknown,
        };
    }
}
