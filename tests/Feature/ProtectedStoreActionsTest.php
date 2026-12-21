<?php

namespace Tests\Feature;

use App\CreatorServices\Models\CreatorService;
use App\CreatorServices\Models\ServiceInquiry;
use App\Storefront\Models\StorefrontOrder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Tests\Support\CreatorProfileFixtures;
use Tests\TestCase;

class ProtectedStoreActionsTest extends TestCase
{
    use DatabaseTransactions, CreatorProfileFixtures;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        Mail::fake();
        Notification::fake();
        Queue::fake();
    }

    public function test_checkout_requires_current_authorization_for_the_matching_store(): void
    {
        $owner = $this->createUser();
        $workspace = $this->createWorkspace($owner);
        $store = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
            'password' => Hash::make('store-password'),
        ]);
        $other = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
            'password' => Hash::make('other-password'),
        ]);
        $product = $this->createDigitalProduct($owner, $workspace, 'approved');
        $product->update(['type' => 'digital', 'price_cents' => 0, 'approved_at' => now()]);
        $store->digitalProducts()->attach($product->id);
        $other->digitalProducts()->attach($product->id);
        $endpoint = "/api/v1/public/stores/{$store->id}/digital-products/{$product->id}/checkout";
        $buyer = ['buyer_name' => 'QA Buyer', 'buyer_email' => 'buyer@example.test'];
        $this->postJson($endpoint, $buyer)->assertForbidden();
        $this->postJson("/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}/checkout", $buyer)
            ->assertForbidden();
        $this->assertSame(0, StorefrontOrder::where('digital_product_id', $product->id)->count());
        $this->unlock($other->id, 'other-password');
        $this->postJson($endpoint, $buyer)->assertForbidden();
        $this->unlock($store->id, 'store-password');
        $this->postJson($endpoint, $buyer)->assertOk();
        $store->update(['password' => Hash::make('new-password')]);
        $this->postJson($endpoint, $buyer)->assertForbidden();
    }

    public function test_inquiry_requires_current_authorization_for_the_matching_store(): void
    {
        $owner = $this->createUser();
        $workspace = $this->createWorkspace($owner);
        $store = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
            'password' => Hash::make('store-password'),
        ]);
        $service = CreatorService::factory()->forStore($store)->published()->create();
        $endpoint = "/api/v1/public/stores/{$store->id}/services/{$service->slug}/inquiries";
        $data = ['name' => 'QA Buyer', 'email' => 'buyer@example.test', 'message' => 'Synthetic inquiry'];
        $this->postJson($endpoint, $data)->assertForbidden();
        $this->assertSame(0, ServiceInquiry::where('creator_service_id', $service->id)->count());
        $this->unlock($store->id, 'store-password');
        $this->postJson($endpoint, $data)->assertCreated();
        $store->update(['password' => Hash::make('new-password')]);
        $this->postJson($endpoint, $data)->assertForbidden();
    }

    private function unlock(int $id, string $password): void
    {
        $this->postJson('/api/v1/links/check-password', [
            'linkeableType' => 'biolink',
            'linkeableId' => $id,
            'password' => $password,
        ])->assertOk();
    }
}
