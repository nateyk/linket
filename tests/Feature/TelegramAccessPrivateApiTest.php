<?php

namespace Tests\Feature;

use App\Models\User;
use App\TelegramAccess\Identity\TelegramAccessIdentityService;
use App\TelegramAccess\TelegramAccessGrantService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Concerns\BuildsTelegramMembershipFixtures;
use Tests\TestCase;
use Tests\Feature\Concerns\UsesStatefulTelegramApi;

class TelegramAccessPrivateApiTest extends TestCase
{
    use BuildsTelegramMembershipFixtures;
    use DatabaseTransactions;
    use UsesStatefulTelegramApi;

    public function testPrivateRoutesRemainDisabledByDefault(): void
    {
        $buyer = User::factory()->create(['email_verified_at' => now()]);
        $this->stateful()->actingAs($buyer)->getJson('/api/v1/telegram-access/identity')->assertNotFound();
        $this->assertDatabaseMissing('telegram_access_identities', ['user_id' => $buyer->id]);
    }

    public function testVerifiedPrivateIdentityConnectionAndConfirmation(): void
    {
        $buyer = User::factory()->create(['email_verified_at' => now()]);
        $history = [];
        $this->bindTelegramResponses([['id' => 123456789, 'is_bot' => true, 'username' => 'SyntheticAccessBot']], $history);
        config()->set('telegram-access.ui_enabled', true);
        config()->set('telegram-access.bot_username', 'SyntheticAccessBot');
        $this->stateful()->actingAs($buyer)->getJson('/api/v1/telegram-access/identity')->assertOk()->assertJsonPath('connected', false);
        $response = $this->postJson('/api/v1/telegram-access/identity/start')->assertCreated()->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $data = $response->json();
        $this->assertStringStartsWith('https://t.me/SyntheticAccessBot?start=ta_', $data['connect_url']);
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        parse_str(parse_url($data['connect_url'], PHP_URL_QUERY), $query);
        $code = app(TelegramAccessIdentityService::class)->captureFromPrivateMessage($query['start'], [
            'from' => ['id' => self::TELEGRAM_BUYER, 'is_bot' => false],
            'chat' => ['id' => self::TELEGRAM_BUYER, 'type' => 'private'],
        ]);
        $this->assertNotNull($code);
        $this->postJson('/api/v1/telegram-access/identity/confirm', [
            'challenge_id' => $data['challenge_id'], 'code' => $code,
        ])->assertOk()->assertExactJson(['connected' => true]);
        $this->getJson('/api/v1/telegram-access/identity')->assertOk()->assertExactJson(['connected' => true]);
        $this->assertCount(1, $history);
    }

    public function testBuyerCanOnlyReadTheirOwnVerifiedPurchaseAndNeverSeesChatIdentifier(): void
    {
        [$product, $buyer, $chat] = $this->telegramOffer();
        $order = $this->syntheticPlatformOrder($product, $buyer);
        $service = app(TelegramAccessGrantService::class);
        $grant = $service->snapshotForOrder($order->id);
        $order->update(['telegram_access_order' => true, 'status' => 'paid', 'paid_at' => now()]);
        $service->activateForOrder($order->id);
        config()->set('telegram-access.ui_enabled', true);
        config()->set('telegram-access.membership_enabled', true);
        $path = '/api/v1/telegram-access/purchases/' . $order->uuid;
        $this->stateful()->actingAs(User::factory()->create(['email_verified_at' => now()]))->getJson($path)->assertNotFound();
        $response = $this->stateful()->actingAs($buyer)->getJson($path)->assertOk()->assertJsonPath('active', true)
            ->assertJsonPath('status', 'connect_required')->assertJsonPath('duration_days', 30);
        $this->assertStringNotContainsString((string) self::CHAT, $response->getContent());
        $this->postJson($path . '/join')->assertUnprocessable();
        $grant->update(['expires_at' => now()->subSecond()]);
        $this->getJson($path)->assertOk()->assertJsonPath('active', false);
        $this->postJson($path . '/join')->assertForbidden();
    }

    public function testBuyerInviteRequiresCurrentPrivateChatRightsAndMatchingOwner(): void
    {
        $this->freezeTime();
        [$product, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        DB::table('storefront_orders')->where('id', $grant->storefront_order_id)->update(['telegram_access_order' => true]);
        DB::table('telegram_access_identities')->insert([
            'user_id' => $product->user_id, 'telegram_user_id' => 1200, 'confirmed_at' => now(),
        ]);
        $history = [];
        $this->bindTelegramResponses([
            ['id' => 123456789, 'is_bot' => true],
            ['id' => self::CHAT, 'type' => 'channel'],
            ['user' => ['id' => 123456789, 'is_bot' => true], 'status' => 'administrator', 'can_invite_users' => true, 'can_restrict_members' => true],
            ['user' => ['id' => 1200, 'is_bot' => false], 'status' => 'creator'],
            $this->presence('left'), $this->inviteResponse(),
        ], $history, verifyChatHealth: true);
        config()->set('telegram-access.ui_enabled', true);
        $path = '/api/v1/telegram-access/purchases/' . $grant->order()->firstOrFail()->uuid . '/join';
        $this->stateful()->actingAs($buyer)->postJson($path)->assertOk()->assertExactJson(['join_url' => self::INVITE, 'status' => 'join_pending']);
        $this->assertCount(6, $history);
        DB::table('telegram_access_chats')->where('id', $chat)->update(['telegram_owner_user_id' => 999]);
        $this->postJson($path)->assertUnprocessable();
        $this->assertCount(6, $history);
    }
}
