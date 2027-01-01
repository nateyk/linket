<?php

namespace App\TelegramAccess\Membership;

use App\TelegramAccess\Bot\TelegramAccessMembershipApi;
use App\TelegramAccess\Bot\TelegramChatHealth;
use Illuminate\Support\Facades\Cache;
use Carbon\CarbonImmutable;
use Throwable;

final class TelegramMembershipReconciler
{
    public function __construct(
        private readonly MembershipAccess $access,
        private readonly MembershipRecords $records,
        private readonly TelegramMembershipPresence $presence,
        private readonly TelegramAccessMembershipApi $api,
        private readonly TelegramChatHealth $health,
    ) {}

    public function reconcile(int $memberId): string
    {
        if (!config('telegram-access.membership_enabled')) {
            return 'disabled';
        }
        $member = $this->records->member($memberId);
        if (!$this->hasManagedEvidence($member)) {
            return 'ignored';
        }
        $context = $this->records->contextForMember($member, $this->access);

        return Cache::lock($context->lockKey(), 60)->block(5, fn () => $this->reconcileLocked($memberId, $context));
    }

    private function reconcileLocked(int $memberId, MembershipContext $context): string
    {
        $member = $this->records->member($memberId);
        if (!$this->hasManagedEvidence($member)) {
            return 'ignored';
        }
        $context = $this->access->context($context->buyerId, $context->chatRecordId);
        if ($this->access->hasGrant($context)) {
            return 'active_grant';
        }
        if (!$context->connected || !in_array($context->chatType, ['supergroup', 'channel'], true)) {
            return 'blocked';
        }

        try {
            $this->health->verify($context->chatRecordId);
            $status = $this->presence->check($context);
        } catch (Throwable) {
            return 'blocked';
        }

        return $this->reconcileObservedMember($context, $member, $status);
    }

    private function reconcileObservedMember(MembershipContext $context, object $member, TelegramMemberStatus $status): string
    {
        if ($status === TelegramMemberStatus::Left || $status === TelegramMemberStatus::Banned) {
            return $this->markRemoved($context, $member->id);
        }
        if ($status === TelegramMemberStatus::Administrative) {
            $this->records->mark($member->id, 'external', ['managed_at' => null]);

            return 'external';
        }
        if ($status !== TelegramMemberStatus::Member || $member->status !== 'managed') {
            return 'uncertain';
        }
        if ($this->access->hasGrant($context)) {
            return 'active_grant';
        }

        return $this->removeIfAuthorityVerified($context, $member);
    }

    private function removeIfAuthorityVerified(MembershipContext $context, object $member): string
    {
        $authority = app(TelegramMembershipEvidence::class)->authority($member);
        if ($authority === MembershipAuthority::External) {
            $this->records->mark($member->id, 'external', ['managed_at' => null]);
            return 'external';
        }
        if ($authority !== MembershipAuthority::Verified) {
            return 'uncertain';
        }
        try {
            $this->health->assertWebhookReadyForRemoval(CarbonImmutable::parse($member->managed_at)->timestamp);
        } catch (Throwable) {
            return 'blocked';
        }
        if (app(TelegramMembershipEvidence::class)->authority($member) !== MembershipAuthority::Verified) {
            return 'uncertain';
        }
        if ($this->access->hasGrant($context)) {
            return 'active_grant';
        }

        return $this->removeManagedMember($context, $member->id);
    }

    private function removeManagedMember(MembershipContext $context, int $memberId): string
    {
        $this->records->mark($memberId, 'removing');
        try {
            $this->api->removeCurrentMember($context->telegramChatId, $context->telegramUserId);
            $status = $this->presence->check($context);
            if ($status === TelegramMemberStatus::Left || $status === TelegramMemberStatus::Banned) {
                return $this->markRemoved($context, $memberId);
            }
        } catch (Throwable) {
            // Unknown side effects are not retried as blind removal commands.
        }
        $this->records->mark($memberId, 'removal_uncertain');

        return 'uncertain';
    }

    private function markRemoved(MembershipContext $context, int $memberId): string
    {
        // A renewal may settle during a remote request. A buyer who still
        // holds a grant must get a truthful rejoin state, not a false expiry.
        $state = $this->access->hasGrant($context) ? 'needs_rejoin' : 'removed';
        $this->records->mark($memberId, $state, ['removed_at' => now()]);

        return $state;
    }

    private function hasManagedEvidence(?object $member): bool
    {
        return $member !== null && $member->managed_at !== null && $member->removed_at === null
            && in_array($member->status, ['managed', 'removing', 'removal_uncertain'], true);
    }
}
