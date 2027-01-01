<?php

namespace App\TelegramAccess\Membership;

use App\TelegramAccess\Models\TelegramAccessGrant;
use DomainException;
use Illuminate\Support\Facades\DB;

final class MembershipAccess
{
    public function context(int $buyerId, int $chatRecordId): MembershipContext
    {
        $identity = DB::table('telegram_access_identities')->where('user_id', $buyerId)->first();
        throw_unless($identity !== null, DomainException::class, 'Connect your Telegram access identity first.');
        $chat = DB::table('telegram_access_chats')->where('id', $chatRecordId)->first();
        throw_unless($chat !== null, DomainException::class, 'Telegram access chat is unavailable.');

        return new MembershipContext($buyerId, $identity, $chat);
    }

    public function hasGrant(MembershipContext $context): bool
    {
        return TelegramAccessGrant::query()
            ->activeForBuyerInChat($context->buyerId, $context->chatRecordId, now())
            ->exists();
    }

    public function assertJoinAllowed(MembershipContext $context): void
    {
        throw_unless($context->connected, DomainException::class, 'Telegram access chat is disconnected.');
        // Basic groups do not guarantee the documented removal/rejoin method.
        throw_unless(in_array($context->chatType, ['supergroup', 'channel'], true), DomainException::class, 'Upgrade the group to a private supergroup before selling access.');
        throw_unless($this->hasGrant($context), DomainException::class, 'An active Telegram access purchase is required.');
    }
}
