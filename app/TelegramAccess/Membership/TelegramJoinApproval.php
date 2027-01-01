<?php

namespace App\TelegramAccess\Membership;

use App\TelegramAccess\Bot\TelegramAccessMembershipApi;
use App\TelegramAccess\Bot\TelegramChatHealth;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Throwable;

final class TelegramJoinApproval
{
    public function __construct(
        private readonly MembershipAccess $access,
        private readonly MembershipRecords $records,
        private readonly TelegramMembershipPresence $presence,
        private readonly TelegramAccessMembershipApi $api,
        private readonly TelegramChatHealth $health,
    ) {}

    /** Ignore unrelated/manual requests, even if the bot is an administrator. */
    public function handle(array $payload, ?int $updateId = null): string
    {
        if (!config('telegram-access.membership_enabled')) {
            return 'ignored';
        }
        $request = TelegramJoinRequest::fromUpdate($payload);
        if (!$request) {
            return 'ignored';
        }
        $invite = $this->records->findInvite($request->inviteLink);
        if (!$invite) {
            return 'ignored';
        }
        $member = $this->records->member((int) $invite->telegram_access_membership_id);
        if (!$member) {
            return 'ignored';
        }
        $context = $this->records->contextForMember($member, $this->access);

        return Cache::lock($context->lockKey(), 60)->block(5, fn () => $this->handleLocked($request, $context, $updateId));
    }

    private function handleLocked(TelegramJoinRequest $request, MembershipContext $context, ?int $updateId): string
    {
        $context = $this->access->context($context->buyerId, $context->chatRecordId);
        $invite = $this->records->findInvite($request->inviteLink);
        if (!$this->matches($request, $context) || !$this->inviteUsable($invite)) {
            return 'ignored';
        }
        $member = $this->records->member((int) $invite->telegram_access_membership_id);
        if (!$this->memberMatches($member, $context)) {
            return 'ignored';
        }

        return $this->approveIfEligible($context, $member, $invite, $updateId);
    }

    private function approveIfEligible(MembershipContext $context, object $member, object $invite, ?int $updateId): string
    {
        try {
            $this->access->assertJoinAllowed($context);
            $this->health->verify($context->chatRecordId);
            $status = $this->presence->check($context);
        } catch (Throwable) {
            return 'ignored';
        }
        if ($status === TelegramMemberStatus::Member || $status === TelegramMemberStatus::Administrative) {
            $this->records->mark($member->id, 'external', ['managed_at' => null]);

            return 'external';
        }
        if ($status !== TelegramMemberStatus::Left || !$this->access->hasGrant($context)) {
            return 'ignored';
        }

        return $this->approveExactMember($context, $member, $invite, $updateId);
    }

    private function approveExactMember(MembershipContext $context, object $member, object $invite, ?int $updateId): string
    {
        $this->records->mark($member->id, 'approving', ['approval_request_update_id' => $updateId, 'approval_requested_at' => now()]);
        $this->records->consumeInvite($invite->id);
        try {
            $this->api->approve($context->telegramChatId, $context->telegramUserId);
            if ($this->presence->check($context) !== TelegramMemberStatus::Member) {
                $this->records->mark($member->id, 'approval_uncertain');

                return 'uncertain';
            }
            $this->records->mark($member->id, 'managed', ['managed_at' => now(), 'removed_at' => null]);
        } catch (Throwable) {
            // Unknown provider outcome never becomes managed automatically.
            $this->records->mark($member->id, 'approval_uncertain');

            return 'uncertain';
        }

        $this->revokeUsedInvite($context, $invite);

        return 'approved';
    }

    private function revokeUsedInvite(MembershipContext $context, object $invite): void
    {
        try {
            $this->api->revokeInvite($context->telegramChatId, $this->records->revealInvite($invite));
            $this->records->revokeInvite($invite->id);
        } catch (Throwable) {
            // It is already consumed locally and will expire at the provider.
        }
    }

    private function matches(TelegramJoinRequest $request, MembershipContext $context): bool
    {
        return $request->chatId === $context->telegramChatId && $request->telegramUserId === $context->telegramUserId;
    }

    private function inviteUsable(?object $invite): bool
    {
        return $invite !== null && $invite->consumed_at === null
            && $invite->revoked_at === null && CarbonImmutable::parse($invite->expires_at)->isFuture();
    }

    private function memberMatches(?object $member, MembershipContext $context): bool
    {
        return $member !== null && (int) $member->telegram_access_identity_id === $context->identityId
            && (int) $member->telegram_access_chat_id === $context->chatRecordId && $member->status === 'pending';
    }
}
