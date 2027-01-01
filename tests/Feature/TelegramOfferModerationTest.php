<?php

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Resources\PublicDigitalProductResource;
use App\TelegramAccess\Bot\TelegramChatHealth;
use Common\Permissions\Models\Permission;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use DomainException;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Tests\Feature\Concerns\UsesStatefulTelegramApi;
use Tests\TestCase;

class TelegramOfferModerationTest extends TestCase
{
    use DatabaseTransactions;
    use UsesStatefulTelegramApi;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function testAdminReadsOnlySafeTermsAndCannotApproveDisconnectedChat(): void
    {
        [$product, $chat] = $this->pendingOffer();
        $admin = User::factory()->create(['email_verified_at' => now()]);
        $admin->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin']));
        Notification::fake();
        $this->stateful()->actingAs($admin)->getJson("/api/v1/admin/items/{$product->id}")
            ->assertOk()->assertJsonPath('data.telegram_access', [
                'duration_days' => 30, 'chat_type' => 'channel', 'connected' => true, 'listing_enabled' => false,
            ])->assertDontSee('-1001234567890');
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => now()]);
        $this->postJson("/api/v1/admin/items/{$product->id}/approve")->assertUnprocessable();
        $this->assertSame('pending_approval', $product->fresh()->status);
        $this->getJson("/api/v1/admin/items/{$product->id}")->assertOk()
            ->assertJsonPath('data.telegram_access.connected', false);
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => null]);
        $this->postJson("/api/v1/admin/items/{$product->id}/approve")->assertOk()->assertJsonPath('status', 'approved');
        $this->assertDatabaseHas('digital_product_review_events', ['digital_product_id' => $product->id, 'event' => 'approved']);
    }

    public function testPublicListingRequiresEveryGateAndExposesOnlyDuration(): void
    {
        [$product, $chat] = $this->pendingOffer();
        $product->update(['status' => 'approved', 'approved_at' => now()]);
        $this->assertFalse($this->isListed($product));
        foreach (['commerce_enabled', 'public_listing_enabled', 'webhook_enabled', 'recovery_enabled'] as $flag) {
            config()->set("telegram-access.{$flag}", true);
        }
        $this->assertTrue($this->isListed($product));
        $public = (new PublicDigitalProductResource($product))->resolve(request());
        $this->assertSame(30, $public['telegram_duration_days']);
        $this->assertArrayNotHasKey('telegram_access', $public);
        $this->assertStringNotContainsString('-1001234567890', json_encode($public));
        $loaded = (new PublicDigitalProductResource($product->load('telegramOffer')))->resolve(request());
        $this->assertSame(30, $loaded['telegram_duration_days']);
        config()->set('telegram-access.recovery_enabled', false);
        $this->assertFalse($this->isListed($product));
        config()->set('telegram-access.recovery_enabled', true);
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => now()]);
        $this->assertFalse($this->isListed($product));
    }

    public function testProviderHealthFailurePreventsDraftCreation(): void
    {
        [$creator, $workspace, $chat] = $this->creatorContext();
        $this->mock(TelegramChatHealth::class)->shouldReceive('verify')->with($chat)
            ->once()->andThrow(new DomainException('synthetic private provider error'));
        $this->stateful()->actingAs($creator)->postJson('/api/v1/items', [
            'type' => 'telegram_access', 'title' => 'Private community', 'price_cents' => 30000,
            'currency' => 'ETB', 'telegram_chat_record_id' => $chat, 'telegram_duration_days' => 30,
        ])->assertUnprocessable()->assertJsonValidationErrors('product')
            ->assertDontSee('synthetic private provider error');
        $this->assertDatabaseMissing('digital_products', ['workspace_id' => $workspace->id, 'type' => 'telegram_access']);
    }

    private function pendingOffer(): array
    {
        [$creator, $workspace, $chat] = $this->creatorContext();
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id, 'user_id' => $creator->id,
            'title' => 'Private community', 'price_cents' => 30000,
            'currency' => 'ETB', 'type' => 'telegram_access', 'status' => 'pending_approval',
        ]);
        DB::table('telegram_access_offers')->insert([
            'digital_product_id' => $product->id, 'telegram_access_chat_id' => $chat, 'duration_days' => 30,
        ]);
        return [$product, $chat];
    }

    private function creatorContext(): array
    {
        config()->set('telegram-access.ui_enabled', true);
        config()->set('telegram-access.membership_enabled', true);
        $creator = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $creator->workspaces()->first() ?? (new CreateWorkspace())->createPersonalWorkspace($creator);
        ActiveWorkspace::clearCache();
        $chat = DB::table('telegram_access_chats')->insertGetId([
            'workspace_id' => $workspace->id, 'telegram_chat_id' => -1001234567890,
            'chat_type' => 'channel', 'verified_at' => now(), 'telegram_owner_user_id' => 1200,
        ]);
        return [$creator, $workspace, $chat];
    }

    private function isListed(DigitalProduct $product): bool
    {
        return DigitalProduct::query()->publiclyListed()->whereKey($product->id)->exists();
    }
}
