<?php

namespace Tests\Feature;

use App\TelegramAccess\Identity\TelegramAccessIdentityService;
use App\TelegramAccess\Membership\TelegramInviteIssuer;
use App\TelegramAccess\Membership\TelegramJoinApproval;
use App\TelegramAccess\Membership\TelegramMembershipReconciler;
use App\Models\User;
use DomainException;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Concerns\BuildsTelegramMembershipFixtures;
use Tests\TestCase;

class TelegramMembershipGuardsTest extends TestCase
{
    use BuildsTelegramMembershipFixtures;
    use DatabaseTransactions;

    public function testUnknownApprovalCannotBecomeManagedOrTriggerAutomaticRemoval(): void
    {
        $this->freezeTime();
        [, $buyer, $chatId, $grant] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([
            $this->presence('left'), $this->inviteResponse(), $this->presence('left'),
            new Response(504, [], '{"ok":false}'),
        ], $history);
        app(TelegramInviteIssuer::class)->issue($buyer->id, $chatId);
        $joins = app(TelegramJoinApproval::class);
        $this->assertSame('uncertain', $joins->handle($this->joinRequest()));
        $this->assertSame('ignored', $joins->handle($this->joinRequest()));
        $member = DB::table('telegram_access_memberships')->where('telegram_access_chat_id', $chatId)->first();
        $this->assertSame('approval_uncertain', $member->status);
        $this->assertNull($member->managed_at);
        $grant->update(['expires_at' => now()->subSecond()]);
        $this->assertSame('ignored', app(TelegramMembershipReconciler::class)->reconcile($member->id));
        $this->assertCount(4, $history);
    }

    public function testExpiredInviteAndUnpaidBuyerCannotApproveMembership(): void
    {
        $this->freezeTime();
        [, $buyer, $chatId, $grant] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([$this->presence('left'), $this->inviteResponse()], $history);
        app(TelegramInviteIssuer::class)->issue($buyer->id, $chatId);
        DB::table('telegram_access_invites')->where('link_hash', hash('sha256', self::INVITE))->update(['expires_at' => now()->subSecond()]);
        $this->assertSame('ignored', app(TelegramJoinApproval::class)->handle($this->joinRequest()));
        $grant->update(['expires_at' => now()->subSecond()]);
        $this->expectException(DomainException::class);
        try {
            app(TelegramInviteIssuer::class)->issue($buyer->id, $chatId);
        } finally {
            $this->assertCount(2, $history);
        }
    }

    public function testWebhookIsDisabledByDefaultAndRejectsInvalidSecret(): void
    {
        $this->postJson('/integrations/telegram-access/webhook', ['update_id' => 1])->assertNotFound();
        $history = [];
        $this->bindTelegramResponses([], $history);
        $this->postJson('/integrations/telegram-access/webhook', ['update_id' => 1])->assertUnauthorized();
        $this->assertDatabaseMissing('telegram_access_webhook_updates', ['update_id' => 1]);
        $this->assertCount(0, $history);
    }

    public function testPrivateStartSendsOneConfirmationCodeAndNeverTouchesNotificationBot(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $service = app(TelegramAccessIdentityService::class);
        $challenge = $service->issue($user->id);
        $history = [];
        $this->bindTelegramResponses([['message_id' => 1]], $history);
        $payload = [
            'update_id' => 102,
            'message' => [
                'from' => ['id' => self::TELEGRAM_BUYER, 'is_bot' => false],
                'chat' => ['id' => self::TELEGRAM_BUYER, 'type' => 'private'],
                'text' => '/start ' . $challenge->token,
            ],
        ];
        $headers = ['X-Telegram-Bot-Api-Secret-Token' => self::SECRET];
        $this->postJson('/integrations/telegram-access/webhook', $payload, $headers)->assertNoContent();
        $this->postJson('/integrations/telegram-access/webhook', $payload, $headers)->assertNoContent();
        $this->assertCount(1, $history);
        $body = json_decode((string) $history[0]['request']->getBody(), true);
        $this->assertSame(self::TELEGRAM_BUYER, $body['chat_id']);
        $this->assertSame(1, preg_match('/code: ([0-9]{6})\./', $body['text'], $matches));
        $this->assertTrue($service->confirm($user->id, $challenge->id, $matches[1]));
        $this->assertDatabaseHas('telegram_access_identities', ['user_id' => $user->id, 'telegram_user_id' => self::TELEGRAM_BUYER]);
        $this->assertDatabaseMissing('telegram_webhook_updates', ['update_id' => 102]);
    }
}
