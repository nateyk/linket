<?php

namespace Tests\Feature;

use App\Storefront\Jobs\SendStorefrontReceipt;
use App\TelegramAccess\Identity\TelegramAccessIdentityService;
use App\TelegramAccess\Membership\MembershipAccess;
use App\TelegramAccess\Membership\MembershipRecords;
use App\TelegramAccess\Membership\TelegramInviteIssuer;
use App\TelegramAccess\Membership\TelegramMembershipDrain;
use App\TelegramAccess\TelegramAccessGrantService;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Concerns\BuildsTelegramMembershipFixtures;
use Tests\TestCase;

class TelegramAccessScheduledRecoveryTest extends TestCase
{
    use BuildsTelegramMembershipFixtures;
    use DatabaseTransactions;

    public function testDisabledSchedulerDoesNotTouchPaidOrMembershipState(): void
    {
        [$product, $buyer, $chat] = $this->telegramOffer();
        $order = $this->syntheticPlatformOrder($product, $buyer);
        app(TelegramAccessGrantService::class)->snapshotForOrder($order->id);
        $order->update(['telegram_access_order' => true, 'status' => 'paid', 'paid_at' => now()->subHour(), 'delivery_status' => 'failed']);
        DB::table('storefront_orders')->where('id', $order->id)->update(['updated_at' => now()->subHour()]);
        $this->artisan('telegram-access:drain')->assertSuccessful();
        $this->assertSame('failed', $order->fresh()->delivery_status);
        $this->assertSame(0, app(TelegramMembershipDrain::class)->run());
    }

    public function testSchedulerRecoversPaidDeliveryWithoutNewSalesOrBot(): void
    {
        Bus::fake([SendStorefrontReceipt::class]);
        [$product, $buyer] = $this->telegramOffer();
        $order = $this->syntheticPlatformOrder($product, $buyer);
        $grant = app(TelegramAccessGrantService::class)->snapshotForOrder($order->id);
        $order->update(['telegram_access_order' => true, 'status' => 'paid', 'paid_at' => now()->subHour(), 'delivery_status' => 'failed']);
        DB::table('storefront_orders')->where('id', $order->id)->update(['updated_at' => now()->subHour()]);
        config()->set('telegram-access.recovery_enabled', true);
        $this->artisan('telegram-access:drain')->assertSuccessful();
        $this->assertSame('delivered', $order->fresh()->delivery_status);
        $this->assertNotNull($grant->fresh()->starts_at);
        $this->artisan('telegram-access:drain')->assertSuccessful();
        $this->assertSame('delivered', $order->fresh()->delivery_status);
    }

    public function testExpiryDrainBacksOffActiveGrantAndDoesNotRepeatRemoval(): void
    {
        $this->freezeTime();
        [, $buyer, $chat, $grant] = $this->activeMembershipOffer();
        $context = app(MembershipAccess::class)->context($buyer->id, $chat);
        $records = app(MembershipRecords::class);
        $member = $records->ensure($context);
        $records->mark($member->id, 'managed', ['managed_at' => now()]);
        $this->recordSyntheticManagedEvidence($member->id);
        $history = [];
        $this->bindTelegramResponses([$this->presence('member'), true, $this->presence('left')], $history);
        config()->set('telegram-access.recovery_enabled', true);
        $this->artisan('telegram-access:drain')->assertSuccessful();
        $this->assertCount(0, $history);
        $this->assertNotNull($records->member($member->id)->next_reconcile_at);
        $grant->update(['expires_at' => now()->subSecond()]);
        $this->artisan('telegram-access:drain')->assertSuccessful();
        $this->assertCount(0, $history);
        $this->travel(3)->minutes();
        $this->artisan('telegram-access:drain')->assertSuccessful();
        $this->assertSame('removed', $records->member($member->id)->status);
        $this->artisan('telegram-access:drain')->assertSuccessful();
        $this->assertCount(3, $history);
    }

    public function testStaleOperationsAreFlaggedAndExpiredSecretsArePruned(): void
    {
        $this->freezeTime();
        [, $buyer, $chat] = $this->activeMembershipOffer();
        $history = [];
        $this->bindTelegramResponses([$this->presence('left'), $this->inviteResponse()], $history);
        app(TelegramInviteIssuer::class)->issue($buyer->id, $chat);
        DB::table('telegram_access_memberships')->where('telegram_access_chat_id', $chat)->update([
            'status' => 'approving', 'updated_at' => now()->subMinutes(10),
        ]);
        DB::table('telegram_access_invites')->where('link_hash', hash('sha256', self::INVITE))->update(['expires_at' => now()->subDays(31)]);
        DB::table('telegram_access_webhook_updates')->insert(['update_id' => 777, 'status' => 'claimed', 'created_at' => now()->subMinutes(10)]);
        $user = \App\Models\User::factory()->create(['email_verified_at' => now()]);
        $challenge = app(TelegramAccessIdentityService::class)->issue($user->id);
        DB::table('telegram_access_link_challenges')->where('public_id', $challenge->id)->update(['expires_at' => now()->subDays(2)]);
        config()->set('telegram-access.recovery_enabled', true);
        $this->artisan('telegram-access:drain')->assertSuccessful();
        $this->assertDatabaseHas('telegram_access_memberships', ['telegram_access_chat_id' => $chat, 'status' => 'approval_uncertain']);
        $this->assertDatabaseMissing('telegram_access_invites', ['link_hash' => hash('sha256', self::INVITE)]);
        $this->assertDatabaseMissing('telegram_access_link_challenges', ['public_id' => $challenge->id]);
        $this->assertDatabaseHas('telegram_access_webhook_updates', ['update_id' => 777, 'status' => 'failed']);
        $this->assertCount(2, $history);
    }
}
