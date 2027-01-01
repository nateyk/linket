<?php

namespace App\TelegramAccess\Membership;

use Carbon\CarbonInterface;
use DomainException;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class MembershipRecords
{
    public function ensure(MembershipContext $context): object
    {
        $keys = [
            'telegram_access_chat_id' => $context->chatRecordId,
            'telegram_access_identity_id' => $context->identityId,
        ];
        DB::table('telegram_access_memberships')->insertOrIgnore([
            ...$keys, 'status' => 'pending', 'created_at' => now(), 'updated_at' => now(),
        ]);
        $record = DB::table('telegram_access_memberships')->where($keys)->first();
        throw_unless($record !== null, DomainException::class, 'Telegram membership could not be recorded.');

        return $record;
    }

    public function member(int $id): ?object
    {
        return DB::table('telegram_access_memberships')->where('id', $id)->first();
    }

    public function contextForMember(object $member, MembershipAccess $access): MembershipContext
    {
        $identity = DB::table('telegram_access_identities')->where('id', $member->telegram_access_identity_id)->first();
        throw_unless($identity !== null, DomainException::class, 'Telegram membership identity is unavailable.');

        return $access->context((int) $identity->user_id, (int) $member->telegram_access_chat_id);
    }

    public function mark(int $memberId, string $status, array $attributes = []): void
    {
        DB::table('telegram_access_memberships')->where('id', $memberId)->update([
            ...$attributes, 'status' => $status, 'updated_at' => now(),
        ]);
    }

    public function activeInvite(int $memberId): ?object
    {
        return DB::table('telegram_access_invites')->where('telegram_access_membership_id', $memberId)
            ->whereNull('consumed_at')->whereNull('revoked_at')->where('expires_at', '>', now())
            ->latest('id')->first();
    }

    public function findInvite(string $link): ?object
    {
        return DB::table('telegram_access_invites')->where('link_hash', hash('sha256', $link))->first();
    }

    public function saveInvite(int $memberId, string $link, CarbonInterface $expiresAt): void
    {
        DB::table('telegram_access_invites')->insert([
            'telegram_access_membership_id' => $memberId,
            'link_hash' => hash('sha256', $link),
            'encrypted_link' => Crypt::encryptString($link),
            'expires_at' => $expiresAt,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function revealInvite(object $invite): string
    {
        return Crypt::decryptString($invite->encrypted_link);
    }

    public function consumeInvite(int $inviteId): void
    {
        DB::table('telegram_access_invites')->where('id', $inviteId)->update(['consumed_at' => now(), 'updated_at' => now()]);
    }

    public function revokeInvite(int $inviteId): void
    {
        DB::table('telegram_access_invites')->where('id', $inviteId)->update(['revoked_at' => now(), 'updated_at' => now()]);
    }
}
