<?php

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\TelegramAccess\Bot\TelegramChatHealth;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;
use Tests\Feature\Concerns\UsesStatefulTelegramApi;

class TelegramNativeOfferTest extends TestCase
{
    use DatabaseTransactions;
    use UsesStatefulTelegramApi;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function testNativePaidItemCreatesImmutableTermsAndUsesExistingReviewWorkflow(): void
    {
        [$creator, $workspace, $chat] = $this->context();
        $this->enableAccess();
        $this->mock(TelegramChatHealth::class)->shouldReceive('verify')->with($chat)->twice();
        $response = $this->stateful()->actingAs($creator)->postJson('/api/v1/items', $this->payload($chat))
            ->assertCreated()->assertJsonPath('data.type', 'telegram_access')
            ->assertJsonPath('data.telegram_access.duration_days', 30);
        $id = $response->json('data.id');
        $this->assertDatabaseHas('telegram_access_offers', ['digital_product_id' => $id, 'telegram_access_chat_id' => $chat, 'duration_days' => 30]);
        $this->assertDatabaseHas('digital_products', ['id' => $id, 'workspace_id' => $workspace->id, 'status' => 'draft']);
        $this->assertFalse(DigitalProduct::findOrFail($id)->files()->exists());
        $this->putJson("/api/v1/items/{$id}", ['title' => 'Edited access', 'price_cents' => 35000])
            ->assertOk()->assertJsonPath('data.title', 'Edited access');
        $this->postJson("/api/v1/items/{$id}/submit")->assertOk()->assertJsonPath('data.status', 'pending_approval');
        $this->assertDatabaseHas('digital_product_review_events', ['digital_product_id' => $id, 'event' => 'submitted']);
        $this->assertFalse(DigitalProduct::query()->publiclyListed()->whereKey($id)->exists());
    }

    public function testCannotCreateFreeOrCrossWorkspaceTelegramOfferOrAttachFiles(): void
    {
        [$creator, , $chat] = $this->context();
        $this->enableAccess();
        $this->mock(TelegramChatHealth::class)->shouldReceive('verify')->never();
        $this->stateful()->actingAs($creator)->postJson('/api/v1/items', [...$this->payload($chat), 'price_cents' => 0])->assertUnprocessable();
        $this->postJson('/api/v1/items', [...$this->payload($chat), 'file_ids' => [100]])->assertUnprocessable();
        $this->postJson('/api/v1/items', [...$this->payload($chat), 'telegram_duration_days' => 15])->assertUnprocessable();
        $this->postJson('/api/v1/items', $this->payload($chat + 100000))->assertUnprocessable();
        $this->assertDatabaseMissing('digital_products', ['user_id' => $creator->id, 'type' => 'telegram_access']);
    }

    public function testDisabledAndUnverifiedOffersNeverBecomeItems(): void
    {
        [$creator, , $chat] = $this->context();
        $this->mock(TelegramChatHealth::class)->shouldReceive('verify')->never();
        $this->stateful()->actingAs($creator)->postJson('/api/v1/items', $this->payload($chat))->assertUnprocessable();
        $this->enableAccess();
        DB::table('telegram_access_chats')->where('id', $chat)->update(['disconnected_at' => now()]);
        $this->postJson('/api/v1/items', $this->payload($chat))->assertUnprocessable();
        $this->assertDatabaseMissing('digital_products', ['user_id' => $creator->id, 'type' => 'telegram_access']);
    }

    public function testExistingOfferRejectsChangingTermsFreePriceAndType(): void
    {
        [$creator, , $chat] = $this->context();
        $this->enableAccess();
        $this->mock(TelegramChatHealth::class)->shouldReceive('verify')->with($chat)->once();
        $response = $this->stateful()->actingAs($creator)->postJson('/api/v1/items', $this->payload($chat))->assertCreated();
        $id = $response->json('data.id');
        $this->putJson("/api/v1/items/{$id}", ['title' => 'Change', 'price_cents' => 30000, 'telegram_duration_days' => 90])->assertUnprocessable();
        $this->putJson("/api/v1/items/{$id}", ['title' => 'Free', 'price_cents' => 0])->assertUnprocessable();
        $this->putJson("/api/v1/items/{$id}", ['title' => 'File', 'price_cents' => 30000, 'type' => 'digital'])->assertUnprocessable();
        $this->postJson("/api/v1/items/{$id}/duplicate")->assertUnprocessable();
        $this->assertDatabaseHas('telegram_access_offers', ['digital_product_id' => $id, 'duration_days' => 30]);
    }

    private function context(): array
    {
        $creator = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $creator->workspaces()->first() ?? (new CreateWorkspace())->createPersonalWorkspace($creator);
        ActiveWorkspace::clearCache();
        $chat = DB::table('telegram_access_chats')->insertGetId([
            'workspace_id' => $workspace->id, 'telegram_chat_id' => -1001234567890,
            'chat_type' => 'channel', 'verified_at' => now(), 'telegram_owner_user_id' => 1200,
        ]);

        return [$creator, $workspace, $chat];
    }

    private function enableAccess(): void
    {
        config()->set('telegram-access.ui_enabled', true);
        config()->set('telegram-access.membership_enabled', true);
    }

    private function payload(int $chat): array
    {
        return [
            'type' => 'telegram_access', 'title' => 'Private community', 'price_cents' => 30000,
            'currency' => 'ETB', 'telegram_chat_record_id' => $chat, 'telegram_duration_days' => 30,
        ];
    }
}
