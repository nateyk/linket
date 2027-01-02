<?php

namespace Tests\Feature;

use App\TelegramAccess\Membership\TelegramInviteIssuer;
use App\TelegramAccess\Membership\TelegramJoinApproval;
use App\TelegramAccess\Membership\TelegramMembershipReconciler;
use App\TelegramAccess\TelegramAccessGrantService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Concerns\BuildsTelegramMembershipFixtures;
use Tests\TestCase;

class TelegramManagedMembershipTest extends TestCase
{
    use BuildsTelegramMembershipFixtures;
    use DatabaseTransactions;

    public function testVerifiedJoinAndExpiryRespectOverlappingPaidGrants(): void
    {
        $this->freezeTime();
        [$product, $buyer, $chatId, $grant] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([
            $this->presence('left'), $this->inviteResponse(),
            $this->presence('left'), true, $this->presence('member'), ['is_revoked' => true],
            $this->presence('member'), true, $this->presence('left'),
        ], $history);

        $link = app(TelegramInviteIssuer::class)->issue($buyer->id, $chatId);
        $this->assertSame(self::INVITE, $link);
        $invite = DB::table('telegram_access_invites')->where('link_hash', hash('sha256', $link))->first();
        $this->assertNotSame($link, $invite->encrypted_link);
        $this->assertSame('ignored', app(TelegramJoinApproval::class)->handle($this->joinRequest(9999)));
        $this->assertCount(2, $history);
        $payload = ['update_id' => 101, 'chat_join_request' => $this->joinRequest()];
        $headers = ['X-Telegram-Bot-Api-Secret-Token' => self::SECRET];
        $this->postJson('/integrations/telegram-access/webhook', $payload, $headers)->assertNoContent();
        $this->postJson('/integrations/telegram-access/webhook', $payload, $headers)->assertNoContent();
        $member = DB::table('telegram_access_memberships')->where('telegram_access_chat_id', $chatId)->first();
        $this->assertSame('managed', $member->status);
        $this->assertNotNull($member->managed_at);
        $this->assertCount(6, $history);
        $event = $this->memberEvent(102);
        $this->postJson('/integrations/telegram-access/webhook', $event, $headers)->assertNoContent();
        $this->postJson('/integrations/telegram-access/webhook', $event, $headers)->assertNoContent();
        $this->assertDatabaseCount('telegram_access_member_events', 1);
        $request = json_decode((string) $history[1]['request']->getBody(), true);
        $this->assertTrue($request['creates_join_request']);
        $this->assertArrayNotHasKey('member_limit', $request);

        // Independent paid time windows: expiration of one cannot remove a
        // member who still owns another active purchase in the same chat.
        $grant->update(['expires_at' => now()->subSecond()]);
        $second = $this->syntheticPlatformOrder($product, $buyer);
        $grants = app(TelegramAccessGrantService::class);
        $grants->snapshotForOrder($second->id);
        $second->update(['status' => 'paid', 'paid_at' => now()]);
        $grants->activateForOrder($second->id);
        $reconciler = app(TelegramMembershipReconciler::class);
        $this->assertSame('active_grant', $reconciler->reconcile($member->id));
        $this->assertCount(6, $history);

        $second->update(['status' => 'refunded']);
        $grants->revokeRefundedOrder($second->id);
        $this->assertSame('removed', $reconciler->reconcile($member->id));
        $this->assertSame('ignored', $reconciler->reconcile($member->id));
        $this->assertCount(9, $history);
        $this->assertStringEndsWith('/unbanChatMember', $history[7]['request']->getUri()->getPath());
        $this->assertSame(['chat_id' => self::CHAT, 'user_id' => self::TELEGRAM_BUYER, 'only_if_banned' => false],
            json_decode((string) $history[7]['request']->getBody(), true));
        $this->assertDatabaseHas('telegram_access_memberships', ['id' => $member->id, 'status' => 'removed']);
    }

    public function testPreExistingMemberIsNotManagedOrRemoved(): void
    {
        [, $buyer, $chatId, $grant] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([$this->presence('member')], $history);
        $this->assertNull(app(TelegramInviteIssuer::class)->issue($buyer->id, $chatId));
        $member = DB::table('telegram_access_memberships')->where('telegram_access_chat_id', $chatId)->first();
        $this->assertSame('external', $member->status);
        $this->assertNull($member->managed_at);
        $grant->update(['expires_at' => now()->subSecond()]);
        $this->assertSame('ignored', app(TelegramMembershipReconciler::class)->reconcile($member->id));
        $this->assertCount(1, $history);
    }
}
