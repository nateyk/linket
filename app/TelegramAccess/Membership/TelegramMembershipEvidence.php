<?php

namespace App\TelegramAccess\Membership;

use App\TelegramAccess\Bot\TelegramAccessBotId;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

final class TelegramMembershipEvidence
{
    public function authority(object $member): MembershipAuthority
    {
        if (!$this->hasApprovalReference($member)) {
            return MembershipAuthority::Pending;
        }
        $from = CarbonImmutable::parse($member->approval_requested_at)->subSeconds(2);
        $through = CarbonImmutable::parse($member->managed_at)->addSeconds(5);
        $events = DB::table('telegram_access_member_events')->where('telegram_access_membership_id', $member->id)
            ->where('access_bot_user_id', TelegramAccessBotId::configured())
            ->where('event_at', '>=', $from)
            ->orderBy('event_at')->orderBy('update_id')->limit(2)->get();

        $first = $events->first();
        if (!$first) {
            return MembershipAuthority::Pending;
        }
        if (!$this->matchesApproval($first, $member, $through)) {
            return MembershipAuthority::External;
        }

        // A later transition might represent a manual departure or rejoin.
        // Never infer the bot still owns such a membership.
        return $events->count() === 1 ? MembershipAuthority::Verified : MembershipAuthority::External;
    }

    private function hasApprovalReference(object $member): bool
    {
        return $member->approval_request_update_id !== null && $member->approval_requested_at !== null
            && $member->managed_at !== null && TelegramAccessBotId::configured() !== null;
    }

    private function matchesApproval(object $event, object $member, CarbonImmutable $through): bool
    {
        return (int) $event->update_id > (int) $member->approval_request_update_id
            && (bool) $event->performed_by_access_bot
            && $event->old_status === 'left' && $event->new_status === 'member'
            && CarbonImmutable::parse($event->event_at)->lessThanOrEqualTo($through);
    }
}
