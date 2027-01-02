<?php

namespace Tests\Feature;

use App\TelegramAccess\Bot\TelegramChatHealth;
use App\TelegramAccess\Membership\MembershipAccess;
use App\TelegramAccess\Membership\MembershipRecords;
use App\TelegramAccess\Membership\TelegramInviteIssuer;
use App\TelegramAccess\Membership\TelegramMembershipReconciler;
use DomainException;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Feature\Concerns\BuildsTelegramMembershipFixtures;
use Tests\TestCase;

class TelegramMembershipEvidenceTest extends TestCase
{
    use BuildsTelegramMembershipFixtures;
    use DatabaseTransactions;

    public function testMissingOrManualRejoinEvidenceNeverAuthorizesRemoval(): void
    {
        $this->freezeTime();
        [, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        $member = $this->managedRow($buyer->id, $chat);
        $grant->update(['expires_at' => now()->subSecond()]);
        $history = [];
        $this->bindTelegramResponses([$this->presence('member'), $this->presence('member')], $history);
        $service = app(TelegramMembershipReconciler::class);
        $this->assertSame('uncertain', $service->reconcile($member->id));
        $this->recordSyntheticManagedEvidence($member->id);
        $headers = ['X-Telegram-Bot-Api-Secret-Token' => self::SECRET];
        // Deliver events out of order. The event sequence, not arrival order,
        // detects departure and subsequent manual re-addition.
        $this->postJson('/integrations/telegram-access/webhook', $this->memberEvent(103, 'left', 'member', false), $headers)->assertNoContent();
        $this->postJson('/integrations/telegram-access/webhook', $this->memberEvent(102, 'member', 'left', false), $headers)->assertNoContent();
        $this->assertSame('external', $service->reconcile($member->id));
        $this->assertCount(2, $history);
        $this->assertDatabaseHas('telegram_access_memberships', ['id' => $member->id, 'status' => 'external', 'managed_at' => null]);
    }

    public function testMembershipEventRequiresSecretAndKnownExactMemberAndIsIdempotent(): void
    {
        $this->freezeTime();
        [, $buyer, $chat] = $this->activeMembershipOffer();
        $member = $this->managedRow($buyer->id, $chat);
        $history = [];
        $this->bindTelegramResponses([], $history);
        $event = $this->memberEvent(777);
        $route = '/integrations/telegram-access/webhook';
        $headers = ['X-Telegram-Bot-Api-Secret-Token' => self::SECRET];
        $this->postJson($route, $event)->assertUnauthorized();
        $other = $event;
        $other['chat_member']['new_chat_member']['user']['id'] = 9999;
        $this->postJson($route, $other, $headers)->assertNoContent();
        $this->assertDatabaseMissing('telegram_access_member_events', ['update_id' => 777]);
        $this->postJson($route, $event, $headers)->assertNoContent();
        $this->postJson($route, $event, $headers)->assertNoContent();
        $this->assertDatabaseCount('telegram_access_member_events', 1);
        $this->assertDatabaseHas('telegram_access_member_events', [
            'update_id' => 777, 'telegram_access_membership_id' => $member->id,
            'performed_by_access_bot' => true, 'old_status' => 'left', 'new_status' => 'member',
        ]);
        $this->assertCount(0, $history);
    }

    #[DataProvider('revocationResponses')]
    public function testInviteCreatedDuringExpiryIsNeverAuthorized(bool $revocationWorks): void
    {
        $this->freezeTime();
        [, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        $history = [];
        $invite = $this->inviteResponse();
        $this->bindTelegramResponses([
            $this->presence('left'),
            function () use ($grant, $invite): Response {
                $grant->update(['expires_at' => now()->subSecond()]);
                return new Response(200, [], json_encode(['ok' => true, 'result' => $invite], JSON_THROW_ON_ERROR));
            },
            $revocationWorks ? ['is_revoked' => true] : new Response(503),
        ], $history);
        try {
            app(TelegramInviteIssuer::class)->issue($buyer->id, $chat);
            $this->fail('Expired grant must not authorize an invite.');
        } catch (DomainException $exception) {
            $this->assertSame('Telegram access changed before the invitation was ready.', $exception->getMessage());
        }
        $this->assertDatabaseMissing('telegram_access_invites', ['link_hash' => hash('sha256', self::INVITE)]);
        $this->assertCount(3, $history);
    }

    public static function revocationResponses(): array
    {
        return ['provider confirmed revocation' => [true], 'provider unavailable' => [false]];
    }

    public function testRenewalDuringReadCannotRemoveManagedMember(): void
    {
        $this->freezeTime();
        [, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        $member = $this->managedRow($buyer->id, $chat);
        $this->recordSyntheticManagedEvidence($member->id);
        $grant->update(['expires_at' => now()->subSecond()]);
        $history = [];
        $this->bindTelegramResponses([function () use ($grant): Response {
            $grant->update(['expires_at' => now()->addDays(30)]);
            return new Response(200, [], json_encode(['ok' => true, 'result' => $this->presence('member')], JSON_THROW_ON_ERROR));
        }], $history);
        $this->assertSame('active_grant', app(TelegramMembershipReconciler::class)->reconcile($member->id));
        $this->assertCount(1, $history);
    }

    private function managedRow(int $buyerId, int $chat): object
    {
        $records = app(MembershipRecords::class);
        $member = $records->ensure(app(MembershipAccess::class)->context($buyerId, $chat));
        $records->mark($member->id, 'managed', ['managed_at' => now()]);
        return $member;
    }
}
