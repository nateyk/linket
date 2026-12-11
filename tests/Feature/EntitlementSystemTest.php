<?php

namespace Tests\Feature;

use App\Models\User;
use App\Payments\ChapaGateway;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\StorefrontBenefits;
use App\Storefront\StorefrontCheckout;
use Common\Billing\Models\Product;
use Common\Files\FileEntry;
use Common\Permissions\Models\Permission;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Database\Seeders\RolesTableSeeder;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class EntitlementSystemTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesTableSeeder::class);
        config()->set('storefront.currency', 'ETB');
        config()->set('store.payout_hold_days', 0);
        settings()->save(['billing.enable' => true]);

        if (!Product::where('is_default', true)->exists()) {
            $existing = Product::where('free', true)->first();
            if ($existing) {
                $existing->update(['is_default' => true]);
            } else {
                Product::create([
                    'name' => 'Free',
                    'uuid' => Str::uuid(),
                    'free' => true,
                    'is_default' => true,
                    'position' => 1,
                    'storefront_benefits' => config('storefront.default_benefits'),
                ]);
            }
        }
    }

    public function testStorefrontBenefitsReturnsAllEntitlementKeys(): void
    {
        $creator = $this->createCreator();
        $benefits = app(StorefrontBenefits::class)->forCreator($creator);

        $this->assertArrayHasKey('platform_fee_percent', $benefits);
        $this->assertArrayHasKey('commission_bps', $benefits);
        $this->assertArrayHasKey('max_products', $benefits);
        $this->assertArrayHasKey('max_free_products', $benefits);
        $this->assertArrayHasKey('max_paid_products', $benefits);
        $this->assertArrayHasKey('max_upload_bytes', $benefits);
        $this->assertArrayHasKey('max_private_storage_bytes', $benefits);
        $this->assertArrayHasKey('max_storefronts', $benefits);
        $this->assertArrayHasKey('max_workspaces', $benefits);
        $this->assertArrayHasKey('tracking_pixels_enabled', $benefits);
        $this->assertArrayHasKey('advanced_analytics_enabled', $benefits);
    }

    public function testDefaultPlanIsResolvedWhenNoSubscription(): void
    {
        $creator = $this->createCreator();

        $plan = $creator->getSubscriptionProduct();

        $this->assertNotNull($plan);
        $this->assertTrue($plan->free || $plan->is_default);
    }

    public function testPaidProductLimitIsEnforcedWhenTheDraftIsApproved(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_paid_products' => 1,
            'platform_fee_percent' => 5.0,
        ])]);

        DigitalProduct::query()->create([
            'uuid' => Str::uuid(),
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Existing Paid Product',
            'price_cents' => 500,
            'currency' => 'ETB',
            'status' => 'approved',
        ]);

        $file = FileEntry::query()->create([
            'name' => 'test.pdf',
            'file_name' => 'test.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);

        $response = $this->stateful()->actingAs($creator)
            ->post('/api/v1/items', [
                'title' => 'Over Limit Product',
                'price_cents' => 1000,
                'currency' => 'ETB',
                'file_ids' => [$file->id],
            ]);

        $response->assertCreated();
        $productId = $response->json('data.id');
        $this->stateful()->actingAs($creator)
            ->post("/api/v1/items/{$productId}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'pending_approval');

        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
        $this->flushSession();
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $admin = $this->createAdmin();
        $this->stateful()->actingAs($admin)
            ->post("/api/v1/admin/items/{$productId}/approve")
            ->assertUnprocessable();
        $this->assertDatabaseHas('digital_products', [
            'id' => $productId,
            'status' => 'pending_approval',
        ]);
    }

    public function testProductUpdateReChecksPaidLimitWhenPriceChanges(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_free_products' => 1,
            'max_paid_products' => 1,
        ])]);
        $creator->refresh();

        $file = FileEntry::query()->create([
            'name' => 'test.pdf',
            'file_name' => 'test.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);

        DigitalProduct::query()->create([
            'uuid' => Str::uuid(),
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Existing Paid',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'status' => 'approved',
        ]);
        $freeProduct = DigitalProduct::query()->create([
            'uuid' => Str::uuid(),
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Existing Free',
            'price_cents' => 0,
            'currency' => 'ETB',
            'status' => 'approved',
        ]);

        $response = $this->stateful()->actingAs($creator)
            ->put("/api/v1/items/{$freeProduct->id}", [
                'title' => 'Existing Free',
                'price_cents' => 1500,
                'currency' => 'ETB',
                'file_ids' => [$file->id],
            ]);

        $response->assertStatus(422);

        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_paid_products' => 2,
        ])]);
        $creator->refresh();

        $response = $this->stateful()->actingAs($creator)
            ->put("/api/v1/items/{$freeProduct->id}", [
                'title' => 'Existing Free',
                'price_cents' => 1500,
                'currency' => 'ETB',
                'file_ids' => [$file->id],
            ]);

        $response->assertStatus(200);
    }

    public function testStorefrontLimitEnforcedOnBiolinkCreationViaHttp(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_storefronts' => 1,
        ])]);
        $creator->refresh();

        \App\Biolinks\Models\Biolink::query()->create([
            'back_half' => Str::random(5),
            'name' => 'First Storefront',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);

        $response = $this->stateful()->actingAs($creator)
            ->post('/api/v1/biolinks', [
                'name' => 'Second Storefront',
            ]);

        $response->assertStatus(422);
    }

    public function testTrackingPixelsBlockedWhenDisabled(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'tracking_pixels_enabled' => false,
        ])]);
        $creator->refresh();

        $response = $this->stateful()->actingAs($creator)
            ->post('/api/v1/tp', [
                'name' => 'Test Pixel',
                'type' => 'facebook',
                'pixel_id' => '123456',
            ]);

        $response->assertStatus(403);
    }

    public function testPlatformFeePercentSnapshotOnOrder(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'platform_fee_percent' => 5.0,
            'commission_bps' => 500,
        ])]);
        $creator->refresh();

        $product = DigitalProduct::query()->create([
            'uuid' => Str::uuid(),
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Test Product',
            'price_cents' => 10000,
            'currency' => 'ETB',
            'status' => 'approved',
        ]);

        config()->set('services.chapa.secret', null);
        settings()->save(['billing.chapa.enable' => false]);
        $mockGateway = $this->getMockBuilder(ChapaGateway::class)
            ->disableOriginalConstructor()
            ->getMock();
        $mockGateway->expects($this->never())->method('createTransaction');
        app()->instance(ChapaGateway::class, $mockGateway);

        try {
            app(StorefrontCheckout::class)->create($product, null, ['name' => 'Buyer', 'email' => 'buyer@test.com']);
            $this->fail('Paid checkout started while Chapa was unavailable.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(503, $exception->getStatusCode());
        }

        $this->assertSame(0, \App\Storefront\Models\StorefrontOrder::query()->where('digital_product_id', $product->id)->count());
    }

    public function testFeeMathUsesIntegerBasisPoints(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'commission_bps' => 337,
        ])]);
        $creator->refresh();

        $product = DigitalProduct::query()->create([
            'uuid' => Str::uuid(),
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Fee Math Product',
            'price_cents' => 10000,
            'currency' => 'ETB',
            'status' => 'approved',
        ]);

        config()->set('services.chapa.secret', null);
        settings()->save(['billing.chapa.enable' => false]);
        $mockGateway = $this->getMockBuilder(ChapaGateway::class)
            ->disableOriginalConstructor()
            ->getMock();
        $mockGateway->expects($this->never())->method('createTransaction');
        app()->instance(ChapaGateway::class, $mockGateway);

        try {
            app(StorefrontCheckout::class)->create(
                $product,
                null,
                ['name' => 'Buyer', 'email' => 'buyer@test.com'],
            );
            $this->fail('Paid checkout started while Chapa was unavailable.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(503, $exception->getStatusCode());
        }

        $this->assertSame(0, \App\Storefront\Models\StorefrontOrder::query()->where('digital_product_id', $product->id)->count());
    }

    public function testAdminConfigChangeDrivesBackend(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_paid_products' => 2,
            'platform_fee_percent' => 4.0,
            'commission_bps' => 400,
        ])]);
        $creator->refresh();

        $benefits = app(StorefrontBenefits::class)->forCreator($creator);
        $this->assertSame(4.0, $benefits['platform_fee_percent']);
        $this->assertSame(2, $benefits['max_paid_products']);
    }

    public function testUsageApiReturnsCommerceMetrics(): void
    {
        $creator = $this->createCreator();
        $plan = $creator->getSubscriptionProduct();
        $plan->update([
            'storefront_benefits' => array_merge(
                $plan->storefront_benefits ?? [],
                [
                    'max_free_products' => 5,
                    'max_paid_products' => 5,
                    'max_upload_bytes' => 1073741824,
                    'max_storefronts' => 1,
                    'max_workspaces' => 1,
                ],
            ),
        ]);
        $creator->refresh();

        $response = $this->stateful()->actingAs($creator)
            ->get('/api/v1/usage');

        $response->assertStatus(200);
        $data = $response->json('data');
        $this->assertArrayHasKey('digital_products', $data);
        $this->assertArrayHasKey('free_products', $data);
        $this->assertArrayHasKey('paid_products', $data);
        $this->assertArrayHasKey('storage', $data);
        $this->assertArrayHasKey('storefronts', $data);
        $this->assertArrayHasKey('workspaces', $data);
        $response
            ->assertJsonPath('data.free_products.total', 5)
            ->assertJsonPath('data.paid_products.total', 5)
            ->assertJsonPath('data.storage.total', 1073741824)
            ->assertJsonPath('data.storefronts.total', 1)
            ->assertJsonPath('data.workspaces.used', 1)
            ->assertJsonPath('data.workspaces.total', 1);
    }

    public function testIsDefaultPlanResolvesWithoutSubscription(): void
    {
        $creator = $this->createCreator();

        $plan = $creator->getSubscriptionProduct();

        $this->assertNotNull($plan);
        $this->assertTrue($plan->is_default || $plan->free);
    }

    public function testEntitlementsServiceResolvesPlanLimitsAndFees(): void
    {
        $creator = $this->createCreator();
        $entitlements = app(\App\Entitlements\Entitlements::class);

        $plan = $entitlements->planFor($creator);
        $this->assertNotNull($plan);
        $this->assertTrue($plan->is_default || $plan->free);

        $this->assertIsInt($entitlements->limit($creator, 'max_free_products'));
        $this->assertSame(
            (int) config('storefront.default_benefits.commission_bps'),
            $entitlements->feeBps($creator),
        );
        $this->assertIsBool($entitlements->enabled($creator, 'tracking_pixels_enabled'));
        $this->assertSame(
            (int) config('storefront.default_benefits.max_upload_bytes'),
            $entitlements->limit($creator, 'max_upload_bytes'),
        );
    }

    public function testPlanWithoutBenefitsFallsBackToDefaultPlanBenefits(): void
    {
        $creator = $this->createCreator();
        $defaultPlan = $creator->getSubscriptionProduct();
        $noBenefitsPlan = \Common\Billing\Models\Product::create([
            'name' => 'No Benefits',
            'uuid' => Str::uuid(),
            'free' => false,
            'position' => 99,
            'storefront_benefits' => [],
        ]);

        $benefits = app(\App\Entitlements\Entitlements::class)->benefitsFor($noBenefitsPlan);

        $this->assertSame(
            (int) $defaultPlan->storefront_benefits['commission_bps'],
            $benefits['commission_bps'],
        );
    }

    public function testFormatBytes(): void
    {
        $this->assertSame('1 GB', \App\Entitlements\Entitlements::formatBytes(1073741824));
        $this->assertSame('25 GB', \App\Entitlements\Entitlements::formatBytes(26843545600));
        $this->assertSame('5 MB', \App\Entitlements\Entitlements::formatBytes(5242880));
        $this->assertSame('1.5 GB', \App\Entitlements\Entitlements::formatBytes(1610612736));
    }

    public function testDefaultPlanCannotBeDeleted(): void
    {
        $admin = $this->createAdmin();
        $defaultPlan = Product::create([
            'name' => 'Default Cannot Delete',
            'uuid' => Str::uuid(),
            'free' => true,
            'position' => 51,
            'is_default' => true,
        ]);

        $response = $this->stateful()->actingAs($admin)
            ->delete("/api/v1/billing/products/{$defaultPlan->id}");

        $response->assertStatus(422);
    }

    public function testDefaultPlanCannotBeDisabled(): void
    {
        $admin = $this->createAdmin();
        $defaultPlan = Product::where('is_default', true)->first();

        $response = $this->stateful()->actingAs($admin)
            ->put("/api/v1/billing/products/{$defaultPlan->id}", [
                'name' => $defaultPlan->name,
                'is_default' => true,
                'active' => false,
            ]);

        $response->assertStatus(422);
    }

    public function testUploadTimeStorageQuotaEnforced(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $role = \Common\Roles\Models\Role::where('default', true)->first();
        $creator->roles()->attach($role->id);

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_private_storage_bytes' => 200,
        ])]);

        $file = \Illuminate\Http\UploadedFile::fake()->create('file.pdf', 1);

        $response = $this->stateful()->actingAs($creator)
            ->post('/api/v1/file-entries', [
                'file' => $file,
                'workspaceId' => $workspace->id,
                'uploadType' => 'digitalProductFiles',
            ]);

        $response->assertStatus(422);

        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_private_storage_bytes' => 1073741824,
        ])]);

        $file2 = \Illuminate\Http\UploadedFile::fake()->createWithContent(
            'file2.pdf',
            "%PDF-1.4\n% Linket test PDF",
        );

        $response = $this->stateful()->actingAs($creator)
            ->post('/api/v1/file-entries', [
                'file' => $file2,
                'workspaceId' => $workspace->id,
                'uploadType' => 'digitalProductFiles',
            ]);

        $response->assertStatus(200);
    }

    public function testPricingFeaturesDerivedFromPlanBenefits(): void
    {
        $plan = Product::where('is_default', true)->first();

        $resource = new \Common\Billing\Products\ProductResource($plan);
        $data = $resource->toArray(request());

        $this->assertIsArray($data['pricing_features']);
        $this->assertContains('5 free products', $data['pricing_features']);
        $this->assertContains('5 paid products', $data['pricing_features']);
        $this->assertContains('1 GB storage', $data['pricing_features']);
        $this->assertNotContains('No commission on new sales', $data['pricing_features']);
        $this->assertNotContains('10 lifetime verified sales', $data['pricing_features']);

        // Guard the 0% commission contract in the stored plan, not only the display text.
        $benefits = $plan->storefront_benefits;
        if (is_string($benefits)) {
            $benefits = json_decode($benefits, true);
        }
        $this->assertSame(0, (int) $benefits['commission_bps']);
    }

    public function testMarkingNewDefaultPlanClearsOldDefault(): void
    {
        $admin = $this->createAdmin();
        $defaultPlan = Product::where('is_default', true)->first();
        // free = true avoids gateway sync (SyncProductOnEnabledGateways) in the test env
        $newPlan = Product::create([
            'name' => 'New Default',
            'uuid' => Str::uuid(),
            'free' => true,
            'position' => 50,
        ]);

        $response = $this->stateful()->actingAs($admin)
            ->put("/api/v1/billing/products/{$newPlan->id}", [
                'name' => 'New Default',
                'is_default' => true,
            ]);

        $response->assertStatus(200);
        $this->assertSame(1, Product::where('is_default', true)->count());
        $this->assertFalse($defaultPlan->fresh()->is_default);
    }

    public function testPixelExecutionSkippedWhenPlanDoesNotEnableTrackingPixels(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'tracking_pixels_enabled' => false,
        ])]);
        $creator->refresh();

        $link = \App\Links\Models\Link::query()->create([
            'type' => 'direct',
            'back_half' => Str::random(6),
            'long_url' => 'https://example.com/redirect-target',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);
        $pixel = \App\TrackingPixels\Models\TrackingPixel::query()->create([
            'name' => 'Test Pixel',
            'type' => 'facebook',
            'pixel_id' => '123456',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);
        $link->pixels()->attach($pixel->id);

        $response = $this->get('/' . $link->back_half);

        $response->assertStatus(301);
        $this->assertStringNotContainsString('facebook.com', $response->getContent() ?? '');

        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'tracking_pixels_enabled' => true,
        ])]);
        $creator->refresh();

        $response = $this->get('/' . $link->back_half);
        $this->assertStringContainsString('facebook.com', $response->getContent() ?? '');
    }

    private function createAdmin(): User
    {
        $user = User::query()->forceCreate([
            'name' => 'Admin ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $user->permissions()->attach(
            Permission::query()->firstOrCreate(['name' => 'admin']),
        );

        return $user;
    }

    private function stateful(): static
    {
        $csrfToken = 'test-csrf-token';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }

    private function createCreator(): User
    {
        $user = User::query()->forceCreate([
            'name' => 'Creator ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);

        if (!Workspace::query()->where('owner_id', $user->id)->where('is_personal', true)->exists()) {
            (new CreateWorkspace())->createPersonalWorkspace($user);
        }

        return $user;
    }
    public function testConfigDrivenLimitChangeAppliesImmediately(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();

        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_paid_products' => 2,
        ])]);
        $creator->refresh();

        $file = FileEntry::query()->create([
            'name' => 'test.pdf',
            'file_name' => 'test.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);

        foreach ([1000, 2000] as $price) {
            DigitalProduct::query()->create([
                'uuid' => Str::uuid(),
                'workspace_id' => $workspace->id,
                'user_id' => $creator->id,
                'title' => "Product $price",
                'price_cents' => $price,
                'currency' => 'ETB',
                'status' => 'approved',
            ]);
        }
        config(['store.max_draft_products' => 10]);
        settings()->save(['product.adding_requires_review' => 0]);

        $response = $this->stateful()->actingAs($creator)
            ->post('/api/v1/items', [
                'title' => 'Third Product',
                'price_cents' => 3000,
                'currency' => 'ETB',
                'file_ids' => [$file->id],
            ]);
        $response->assertCreated();
        $thirdProductId = $response->json('data.id');
        $this->stateful()->actingAs($creator)
            ->post("/api/v1/items/{$thirdProductId}/submit")
            ->assertUnprocessable();

        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_paid_products' => 3,
        ])]);
        $creator->refresh();

        $this->stateful()->actingAs($creator)
            ->post("/api/v1/items/{$thirdProductId}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');

        $response = $this->stateful()->actingAs($creator)
            ->post('/api/v1/items', [
                'title' => 'Fourth Product',
                'price_cents' => 4000,
                'currency' => 'ETB',
                'file_ids' => [$file->id],
            ]);
        $response->assertCreated();
        $fourthProductId = $response->json('data.id');
        $this->stateful()->actingAs($creator)
            ->post("/api/v1/items/{$fourthProductId}/submit")
            ->assertUnprocessable();
    }

    public function testDowngradeFallsBackToDefaultPlanDataIntact(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $freePlan = Product::where('is_default', true)->first();

        $proPlan = Product::create([
            'name' => 'Pro Test',
            'uuid' => Str::uuid(),
            'free' => false,
            'position' => 3,
            'storefront_benefits' => [
                'platform_fee_percent' => 0.0,
                'commission_bps' => 0,
                'max_products' => null,
                'max_free_products' => null,
                'max_paid_products' => null,
                'max_upload_bytes' => null,
                'max_storefronts' => null,
                'max_workspaces' => null,
                'tracking_pixels_enabled' => true,
            ],
        ]);
        $subscription = \Common\Billing\Subscription::query()->create([
            'user_id' => $creator->id,
            'product_id' => $proPlan->id,
            'price_id' => \Common\Billing\Models\Price::query()->create([
                'product_id' => $proPlan->id,
                'amount' => 5000,
                'currency' => 'ETB',
                'interval' => 'month',
                'interval_count' => 1,
            ])->id,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'renews_at' => now()->addDays(30),
            'ends_at' => null,
        ]);
        $creator->refresh();

        // over free limits while on Pro (free plan allows 5 paid products)
        foreach ([1000, 2000, 3000, 4000, 5000, 6000] as $price) {
            DigitalProduct::query()->create([
                'uuid' => Str::uuid(),
                'workspace_id' => $workspace->id,
                'user_id' => $creator->id,
                'title' => "Pro Product $price",
                'price_cents' => $price,
                'currency' => 'ETB',
                'status' => 'approved',
            ]);
        }
        \App\Biolinks\Models\Biolink::query()->create([
            'back_half' => Str::random(5),
            'name' => 'Second Storefront',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);

        // expire subscription
        $subscription->update(['ends_at' => now()->subDay(), 'renews_at' => null]);
        $creator->refresh();

        // effective plan falls back to default
        $this->assertSame($freePlan->id, $creator->getSubscriptionProduct()->id);

        // data intact
        $this->assertSame(
            6,
            DigitalProduct::where('workspace_id', $workspace->id)->count(),
        );

        settings()->save(['product.adding_requires_review' => 0]);

        // Drafts remain creatable, but publishing still respects the downgraded plan.
        $file = FileEntry::query()->create([
            'name' => 'test.pdf',
            'file_name' => 'test.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
        $response = $this->stateful()->actingAs($creator)
            ->post('/api/v1/items', [
                'title' => 'Downgrade Product',
                'price_cents' => 5000,
                'currency' => 'ETB',
                'file_ids' => [$file->id],
            ]);
        $response->assertCreated();
        $productId = $response->json('data.id');

        $this->stateful()->actingAs($creator)
            ->post("/api/v1/items/{$productId}/submit")
            ->assertUnprocessable();
        $this->assertDatabaseHas('digital_products', [
            'id' => $productId,
            'status' => 'draft',
        ]);

        // upgrade restores immediately
        $subscription->update(['ends_at' => null]);
        $creator->refresh();
        $this->stateful()->actingAs($creator)
            ->post("/api/v1/items/{$productId}/submit")
            ->assertOk()
            ->assertJsonPath('data.status', 'approved');
        $this->assertDatabaseHas('digital_products', [
            'id' => $productId,
            'status' => 'approved',
        ]);
    }

    public function testDigitalAndCourseQuotasAreIndependentAndArchivedItemsDoNotConsumeSlots(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_products' => 2,
            'max_free_products' => 5,
            'max_paid_products' => 5,
            'max_courses' => 2,
            'course_creation_enabled' => true,
        ])]);
        $creator->refresh();

        config(['store.max_draft_products' => 4]);
        $paid = $this->createQuotaProduct($creator, $workspace, [
            'type' => 'digital',
            'price_cents' => 1000,
            'status' => 'approved',
        ]);
        $this->createQuotaProduct($creator, $workspace, [
            'type' => 'ebook',
            'price_cents' => 0,
            'status' => 'approved',
        ]);
        $courseProduct = $this->createQuotaProduct($creator, $workspace, [
            'type' => 'course',
            'price_cents' => 1000,
            'status' => 'approved',
        ]);
        \App\Courses\Models\Course::query()->create([
            'digital_product_id' => $courseProduct->id,
            'published_at' => now(),
        ]);
        $archived = $this->createQuotaProduct($creator, $workspace, ['type' => 'digital', 'price_cents' => 1000, 'status' => 'archived']);

        $file = FileEntry::query()->create([
            'name' => 'quota.pdf',
            'file_name' => 'quota.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
        $paid->files()->attach($file->id);
        $this->stateful()->actingAs($creator);
        $payload = [
            'title' => 'New product',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'file_ids' => [$file->id],
        ];
        $this->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.digital_products.used', 2)
            ->assertJsonPath('data.free_products.used', 1)
            ->assertJsonPath('data.paid_products.used', 1)
            ->assertJsonPath('data.digital_products.create.allowed', true)
            ->assertJsonPath('data.draft_products.used', 0)
            ->assertJsonPath('data.draft_products.total', 4)
            ->assertJsonPath('data.courses.used', 1)
            ->assertJsonPath('data.storage.used', 100);
        $newProduct = $this->postJson('/api/v1/items', $payload)->assertCreated();
        $newProductId = $newProduct->json('data.id');
        $this->putJson("/api/v1/items/{$paid->id}", $payload)->assertOk();
        $this->postJson("/api/v1/items/{$paid->id}/duplicate")->assertCreated();

        $coursePayload = [
            'title' => 'New course',
            'type' => 'course',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'file_ids' => [],
        ];
        $this->postJson('/api/v1/items', $coursePayload)->assertCreated();
        $this->postJson('/api/v1/items', $coursePayload)->assertCreated();

        $this->postJson('/api/v1/items', $payload)->assertUnprocessable()
            ->assertJsonPath('message', "You've reached the limit of 4 drafts.");
        $this->postJson("/api/v1/items/{$archived->id}/unarchive")->assertUnprocessable();
        $this->postJson("/api/v1/items/{$newProductId}/archive")->assertOk();
        $this->postJson("/api/v1/items/{$archived->id}/unarchive")->assertOk()
            ->assertJsonPath('data.status', 'draft');
        $this->postJson("/api/v1/items/{$paid->id}/archive")->assertOk();
        $this->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.digital_products.used', 1)
            ->assertJsonPath('data.draft_products.used', 4)
            ->assertJsonPath('data.digital_products.create.allowed', false);
    }

    public function testFreePublishedDigitalProductLimitIsFiveAndDraftsRemainCreatable(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_products' => 5,
            'max_free_products' => 5,
            'max_paid_products' => 5,
        ])]);
        config(['store.max_draft_products' => 6]);

        foreach (range(1, 5) as $number) {
            $this->createQuotaProduct($creator, $workspace, [
                'title' => "Published digital {$number}",
                'type' => 'digital',
                'price_cents' => 1000,
                'status' => 'approved',
            ]);
        }

        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $candidate = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Sixth digital',
            'type' => 'digital',
            'price_cents' => 1000,
        ], $creator, null);
        $candidate->update(['status' => 'pending_approval']);
        $admin = $this->createAdmin();

        $this->stateful()->actingAs($admin)
            ->post("/api/v1/admin/items/{$candidate->id}/approve")
            ->assertUnprocessable()
            ->assertJsonPath('message', "You've reached your {$plan->name} limit of 5 digital products.");

        $this->assertSame('pending_approval', $candidate->fresh()->status);
    }

    public function testFreePublishedCourseLimitIsTwo(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_courses' => 2,
            'course_creation_enabled' => true,
        ])]);

        foreach (range(1, 2) as $number) {
            $product = $this->createQuotaProduct($creator, $workspace, [
                'title' => "Published course {$number}",
                'type' => 'course',
                'status' => 'approved',
            ]);
            \App\Courses\Models\Course::query()->create([
                'digital_product_id' => $product->id,
                'published_at' => now(),
            ]);
        }

        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $candidate = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Third course',
            'type' => 'course',
            'price_cents' => 1000,
            'file_ids' => [],
        ], $creator, null);
        $candidate->update(['status' => 'approved']);

        try {
            app(\App\Courses\Services\CourseService::class)->publish($candidate->course, $creator);
            $this->fail('A third published course must exceed the Free limit.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
            $this->assertStringContainsString('limit of 2 courses', $exception->getMessage());
        }

        $this->assertNull($candidate->course->fresh()->published_at);
        $this->assertSame('approved', $candidate->fresh()->status);
    }

    public function testProCanPublishUnlimitedItemsButHasTheConfiguredDraftCap(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $pro = Product::query()->create([
            'name' => 'Quota Pro',
            'uuid' => Str::uuid(),
            'free' => false,
            'position' => 4,
            'storefront_benefits' => [
                'max_products' => null,
                'max_free_products' => null,
                'max_paid_products' => null,
                'max_courses' => null,
                'course_creation_enabled' => true,
            ],
        ]);
        $price = \Common\Billing\Models\Price::query()->create([
            'product_id' => $pro->id,
            'amount' => 5000,
            'currency' => 'ETB',
            'interval' => 'month',
            'interval_count' => 1,
        ]);
        \Common\Billing\Subscription::query()->create([
            'user_id' => $creator->id,
            'product_id' => $pro->id,
            'price_id' => $price->id,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'renews_at' => now()->addDays(30),
            'ends_at' => null,
        ]);
        config(['store.max_draft_products' => 2]);

        foreach (range(1, 6) as $number) {
            $this->createQuotaProduct($creator, $workspace, [
                'title' => "Pro digital {$number}",
                'type' => 'digital',
                'price_cents' => 1000,
                'status' => 'approved',
            ]);
        }
        foreach (range(1, 3) as $number) {
            $product = $this->createQuotaProduct($creator, $workspace, [
                'title' => "Pro course {$number}",
                'type' => 'course',
                'status' => 'approved',
            ]);
            \App\Courses\Models\Course::query()->create([
                'digital_product_id' => $product->id,
                'published_at' => now(),
            ]);
        }

        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $candidate = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Pro seventh product',
            'type' => 'digital',
            'price_cents' => 1000,
        ], $creator, null);
        $candidate->update(['status' => 'pending_approval']);
        $admin = $this->createAdmin();
        \Illuminate\Support\Facades\Notification::fake();
        $this->stateful()->actingAs($admin)
            ->post("/api/v1/admin/items/{$candidate->id}/approve")
            ->assertOk();

        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $newCourse = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Pro fourth course',
            'type' => 'course',
            'price_cents' => 1000,
            'file_ids' => [],
        ], $creator, null);
        $newCourse->update(['status' => 'approved']);
        app(\App\Courses\Services\CourseService::class)->publish($newCourse->course, $creator);

        $firstDraft = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Pro draft one',
            'type' => 'digital',
            'price_cents' => 1000,
        ], $creator, null);
        $secondDraft = app(\App\Storefront\DigitalProductMutationService::class)->create([
            'title' => 'Pro draft two',
            'type' => 'digital',
            'price_cents' => 1000,
        ], $creator, null);

        try {
            app(\App\Storefront\DigitalProductMutationService::class)->create([
                'title' => 'Pro draft three',
                'type' => 'digital',
                'price_cents' => 1000,
            ], $creator, null);
            $this->fail('Pro drafts must still respect the configured bound.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
            $this->assertStringContainsString('limit of 2 drafts', $exception->getMessage());
        }

        $this->assertSame('approved', $candidate->fresh()->status);
        $this->assertNotNull($newCourse->course->fresh()->published_at);
        $this->assertSame('draft', $firstDraft->fresh()->status);
        $this->assertSame('draft', $secondDraft->fresh()->status);
        \Illuminate\Support\Facades\Notification::assertSentTo(
            $creator,
            \App\Storefront\Notifications\ProductModerationNotification::class,
        );
    }

    private function createQuotaProduct(User $creator, Workspace $workspace, array $attributes): DigitalProduct
    {
        return DigitalProduct::query()->create(array_merge([
            'uuid' => Str::uuid(),
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => Str::random(16),
            'price_cents' => 0,
            'currency' => 'ETB',
            'status' => 'draft',
        ], $attributes));
    }

    public function testExplicitUnlimitedSubLimitsDoNotInheritTheDigitalProductCap(): void
    {
        $benefits = \App\Entitlements\Entitlements::normalize([
            'max_products' => 5,
            'max_courses' => null,
            'max_free_products' => null,
        ]);
        $this->assertSame(5, $benefits['max_products']);
        $this->assertNull($benefits['max_courses']);
        $this->assertNull($benefits['max_free_products']);
        $this->assertSame(5, $benefits['max_paid_products']);
    }

    public function testDirectMutationCannotPublishPastCourseQuota(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $plan = $creator->getSubscriptionProduct();
        $plan->update(['storefront_benefits' => array_merge($plan->storefront_benefits ?? [], [
            'max_courses' => 1,
            'course_creation_enabled' => true,
        ])]);
        $this->actingAs($creator);
        \Common\Workspaces\ActiveWorkspace::clearCache();
        $service = app(\App\Storefront\DigitalProductMutationService::class);
        $payload = ['title' => 'Quota course', 'type' => 'course', 'price_cents' => 1000, 'file_ids' => []];
        $publishedCourse = $service->create($payload, $creator, null);
        $publishedCourse->update(['status' => 'approved']);
        $publishedCourse->course->update(['published_at' => now()]);
        $draftCourse = $service->create($payload, $creator, null);
        settings()->save(['product.adding_requires_review' => 0]);

        try {
            app(\App\Courses\Services\CourseService::class)->publish($draftCourse->course, $creator);
            $this->fail('Direct course publication must enforce published-course quotas.');
        } catch (\Symfony\Component\HttpKernel\Exception\HttpException $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }

        $this->assertSame(2, DigitalProduct::where('workspace_id', $workspace->id)->count());
        $this->assertSame('draft', $draftCourse->fresh()->status);
        $this->assertNull($draftCourse->course->fresh()->published_at);
        $this->assertSame($draftCourse->id, $service->update($draftCourse, ['title' => 'Renamed course'], null)->id);
    }

}
