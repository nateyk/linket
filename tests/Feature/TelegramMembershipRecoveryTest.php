<?php

namespace Tests\Feature;

use App\Models\User;
use App\TelegramAccess\Identity\TelegramAccessIdentityService;
use App\TelegramAccess\Membership\MembershipAccess;
use App\TelegramAccess\Membership\MembershipRecords;
use App\TelegramAccess\Membership\TelegramInviteIssuer;
use App\TelegramAccess\Membership\TelegramJoinApproval;
use App\TelegramAccess\Membership\TelegramMemberStatus;
use App\TelegramAccess\Membership\TelegramMembershipReconciler;
use DomainException;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Concerns\BuildsTelegramMembershipFixtures;
use Tests\TestCase;

class TelegramMembershipRecoveryTest extends TestCase
{
    use BuildsTelegramMembershipFixtures;
    use DatabaseTransactions;

    public function testRepeatedInviteAndExternalMembershipEvidence(): void
    {
        $this->freezeTime();
        [, $buyer, $chat] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([
            $this->presence('left'), $this->inviteResponse(),
            $this->presence('left'), $this->presence('administrator'),
        ], $history);
        $issuer = app(TelegramInviteIssuer::class);
        $this->assertSame(self::INVITE, $issuer->issue($buyer->id, $chat));
        $this->assertSame(self::INVITE, $issuer->issue($buyer->id, $chat));
        $this->assertSame('external', app(TelegramJoinApproval::class)->handle($this->joinRequest()));
        $this->assertDatabaseHas('telegram_access_memberships', [
            'telegram_access_chat_id' => $chat, 'status' => 'external', 'managed_at' => null,
        ]);
        $this->assertCount(4, $history);
    }

    public function testDisabledMalformedAndUnknownJoinRequestsNeverContactTelegram(): void
    {
        $joins = app(TelegramJoinApproval::class);
        $this->assertSame('ignored', $joins->handle($this->joinRequest()));
        $history = [];
        $this->bindTelegramResponses([], $history);
        $this->assertSame('ignored', $joins->handle([]));
        $badInvite = $this->joinRequest();
        $badInvite['invite_link']['creates_join_request'] = false;
        $this->assertSame('ignored', $joins->handle($badInvite));
        $this->assertSame('ignored', $joins->handle($this->joinRequest()));
        $this->assertCount(0, $history);
    }

    public function testDisconnectedExpiredAndBannedRequestsStayUnapproved(): void
    {
        $this->freezeTime();
        [, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([
            $this->presence('left'), $this->inviteResponse(), $this->presence('kicked'),
        ], $history);
        app(TelegramInviteIssuer::class)->issue($buyer->id, $chat);
        $joins = app(TelegramJoinApproval::class);
        $this->assertSame('ignored', $joins->handle($this->joinRequest()));
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => now()]);
        $this->assertSame('ignored', $joins->handle($this->joinRequest()));
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => null]);
        $grant->update(['expires_at' => now()->subSecond()]);
        $this->assertSame('ignored', $joins->handle($this->joinRequest()));
        $this->assertCount(3, $history);
    }

    public function testSuccessfulApprovalWithoutObservedMembershipIsUncertain(): void
    {
        $this->freezeTime();
        [, $buyer, $chat] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([
            $this->presence('left'), $this->inviteResponse(), $this->presence('left'),
            true, $this->presence('left'), $this->presence('member'),
        ], $history);
        $issuer = app(TelegramInviteIssuer::class);
        $issuer->issue($buyer->id, $chat);
        $this->assertSame('uncertain', app(TelegramJoinApproval::class)->handle($this->joinRequest()));
        $this->assertNull($issuer->issue($buyer->id, $chat));
        $this->assertDatabaseHas('telegram_access_memberships', [
            'telegram_access_chat_id' => $chat, 'status' => 'approval_uncertain', 'managed_at' => null,
        ]);
    }

    public function testRevocationFailureDoesNotUndoConfirmedApprovalOrCreateAnotherInvite(): void
    {
        $this->freezeTime();
        [, $buyer, $chat] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([
            $this->presence('left'), $this->inviteResponse(), $this->presence('left'),
            true, $this->presence('member'), new Response(503), $this->presence('member'),
        ], $history);
        $issuer = app(TelegramInviteIssuer::class);
        $issuer->issue($buyer->id, $chat);
        $this->assertSame('approved', app(TelegramJoinApproval::class)->handle($this->joinRequest()));
        $this->assertNull($issuer->issue($buyer->id, $chat));
        $this->assertDatabaseHas('telegram_access_memberships', ['telegram_access_chat_id' => $chat, 'status' => 'managed']);
        $this->assertCount(7, $history);
    }

    public function testUncertainRemovalIsReadOnlyAndEventuallyRecordsDeparture(): void
    {
        [, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        $member = $this->managedMember($buyer->id, $chat);
        $grant->update(['expires_at' => now()->subSecond()]);
        $history = [];
        $this->bindTelegramResponses([
            $this->presence('member'), new Response(504), $this->presence('member'), $this->presence('kicked'),
        ], $history);
        $service = app(TelegramMembershipReconciler::class);
        $this->assertSame('uncertain', $service->reconcile($member->id));
        $this->assertSame('uncertain', $service->reconcile($member->id));
        $this->assertSame('removed', $service->reconcile($member->id));
        $this->assertCount(4, $history);
        $this->assertDatabaseHas('telegram_access_memberships', ['id' => $member->id, 'status' => 'removed']);
    }

    public function testManagedMemberWithChangedPermissionsIsNotRemoved(): void
    {
        [, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        $member = $this->managedMember($buyer->id, $chat);
        $grant->update(['expires_at' => now()->subSecond()]);
        $history = [];
        $service = app(TelegramMembershipReconciler::class);
        $this->assertSame('disabled', $service->reconcile($member->id));
        $this->bindTelegramResponses([
            new Response(503), $this->presence('restricted'), $this->presence('administrator'),
        ], $history);
        $service = app(TelegramMembershipReconciler::class);
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => now()]);
        $this->assertSame('blocked', $service->reconcile($member->id));
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => null]);
        $this->assertSame('blocked', $service->reconcile($member->id));
        $this->assertSame('uncertain', $service->reconcile($member->id));
        $this->assertSame('external', $service->reconcile($member->id));
        $this->assertCount(3, $history);
        $this->assertDatabaseHas('telegram_access_memberships', ['id' => $member->id, 'status' => 'external', 'managed_at' => null]);
    }

    public function testUnconfirmedRemovalResponseIsNotReportedAsRemoved(): void
    {
        [, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        $member = $this->managedMember($buyer->id, $chat);
        $grant->update(['expires_at' => now()->subSecond()]);
        $history = [];
        $this->bindTelegramResponses([$this->presence('member'), true, $this->presence('member')], $history);
        $this->assertSame('uncertain', app(TelegramMembershipReconciler::class)->reconcile($member->id));
        $this->assertDatabaseHas('telegram_access_memberships', ['id' => $member->id, 'status' => 'removal_uncertain']);
    }

    public function testIdentityMismatchAndUnknownEvidenceNeverPermitRemoval(): void
    {
        $this->assertSame(TelegramMemberStatus::Unknown, TelegramMemberStatus::fromEvidence(
            ['status' => 'restricted', 'is_member' => true, 'user' => ['id' => self::TELEGRAM_BUYER]], self::TELEGRAM_BUYER,
        ));
        $this->assertSame(TelegramMemberStatus::Unknown, TelegramMemberStatus::fromEvidence(
            $this->presence('future-unknown'), self::TELEGRAM_BUYER,
        ));
        $this->expectException(DomainException::class);
        TelegramMemberStatus::fromEvidence($this->presence('member'), 999);
    }

    public function testWebhookMalformedAndFailedPrivateDeliveryAreSafe(): void
    {
        $history = [];
        $this->bindTelegramResponses([new Response(503)], $history);
        $headers = ['X-Telegram-Bot-Api-Secret-Token' => self::SECRET];
        $this->postJson('/integrations/telegram-access/webhook', ['update_id' => -1], $headers)->assertNoContent();
        $this->postJson('/integrations/telegram-access/webhook', ['update_id' => 210, 'message' => []], $headers)->assertNoContent();
        $user = User::factory()->create(['email_verified_at' => now()]);
        $challenge = app(TelegramAccessIdentityService::class)->issue($user->id);
        $message = [
            'from' => ['id' => self::TELEGRAM_BUYER, 'is_bot' => false],
            'chat' => ['id' => self::TELEGRAM_BUYER, 'type' => 'private'],
            'text' => 'hello',
        ];
        $this->postJson('/integrations/telegram-access/webhook', ['update_id' => 211, 'message' => $message], $headers)->assertNoContent();
        $message['text'] = '/start ' . $challenge->token;
        $this->postJson('/integrations/telegram-access/webhook', ['update_id' => 212, 'message' => $message], $headers)->assertNoContent();
        $this->assertDatabaseHas('telegram_access_webhook_updates', ['update_id' => 212, 'status' => 'failed']);
        $this->assertCount(1, $history);
    }

    private function managedMember(int $buyerId, int $chatId): object
    {
        $context = app(MembershipAccess::class)->context($buyerId, $chatId);
        $records = app(MembershipRecords::class);
        $member = $records->ensure($context);
        $records->mark($member->id, 'managed', ['managed_at' => now()]);

        return $member;
    }
}
