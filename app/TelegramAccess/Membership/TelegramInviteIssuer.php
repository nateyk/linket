<?php

namespace App\TelegramAccess\Membership;

use App\TelegramAccess\Bot\TelegramAccessMembershipApi;
use App\TelegramAccess\Bot\TelegramChatHealth;
use DomainException;
use Illuminate\Support\Facades\Cache;
use Throwable;

final class TelegramInviteIssuer
{
    public function __construct(
        private readonly MembershipAccess $access,
        private readonly MembershipRecords $records,
        private readonly TelegramMembershipPresence $presence,
        private readonly TelegramAccessMembershipApi $api,
        private readonly TelegramChatHealth $health,
    ) {}

    /** Return a private link to the authenticated buyer, or null if already a member. */
    public function issue(int $buyerId, int $chatRecordId): ?string
    {
        throw_unless(config('telegram-access.membership_enabled'), DomainException::class, 'Telegram membership is not yet available.');
        $context = $this->access->context($buyerId, $chatRecordId);

        return Cache::lock($context->lockKey(), 60)->block(5, fn () => $this->issueLocked($buyerId, $chatRecordId));
    }

    private function issueLocked(int $buyerId, int $chatRecordId): ?string
    {
        $context = $this->access->context($buyerId, $chatRecordId);
        $this->access->assertJoinAllowed($context);
        $this->health->verify($context->chatRecordId);
        $member = $this->records->ensure($context);
        $status = $this->presence->check($context);
        $this->access->assertJoinAllowed($this->access->context($buyerId, $chatRecordId));

        if ($status === TelegramMemberStatus::Member || $status === TelegramMemberStatus::Administrative) {
            $this->recordExistingMember($member, $status);

            return null;
        }

        throw_unless($status === TelegramMemberStatus::Left, DomainException::class, 'Telegram membership is unavailable; check with the chat owner.');
        $this->records->mark($member->id, 'pending', ['managed_at' => null, 'removed_at' => null]);

        $existing = $this->records->activeInvite($member->id);
        if ($existing) {
            return $this->records->revealInvite($existing);
        }

        return $this->createPrivateInvite($context, (int) $member->id);
    }

    private function recordExistingMember(object $member, TelegramMemberStatus $status): void
    {
        // Preserve a managed membership only while the bot still sees a
        // regular member it previously approved. Admin/manual is not managed.
        if ($status === TelegramMemberStatus::Member && $member->status === 'managed') {
            return;
        }
        if (in_array($member->status, ['approving', 'approval_uncertain', 'removing', 'removal_uncertain'], true)) {
            return;
        }

        $this->records->mark($member->id, 'external', ['managed_at' => null]);
    }

    private function createPrivateInvite(MembershipContext $context, int $memberId): string
    {
        $expires = now()->addMinutes(10)->startOfSecond();
        $link = $this->api->createInvite($context->telegramChatId, $expires->timestamp);
        try {
            $this->access->assertJoinAllowed($this->access->context($context->buyerId, $context->chatRecordId));
            $this->records->saveInvite($memberId, $link, $expires);
        } catch (Throwable) {
            try {
                $this->api->revokeInvite($context->telegramChatId, $link);
            } catch (Throwable) {
                // No local invite authorization exists; the link expires shortly.
            }
            throw new DomainException('Telegram access changed before the invitation was ready.');
        }

        return $link;
    }
}
