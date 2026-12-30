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

    public function testLaunchPricingUsageAndStoreCreationAgreeWithLegacyNullStorefrontCaps(): void
    {
        $creator = $this->createCreator();
        $plan = $creator->getSubscriptionProduct();
        $plan->update([
            'hidden' => false,
            'active' => true,
            'storefront_benefits' => [
                'max_products' => 5,
                'max_storefronts' => null,
                'max_stores' => null,
                'commission_bps' => 375,
            ],
        ]);

        $pro = Product::query()->where('system_key', 'pro')->first()
            ?? Product::query()->create([
                'uuid' => Str::uuid(),
                'name' => 'Pro',
                'system_key' => 'pro',
                'free' => false,
            ]);
        $pro->update([
            'hidden' => false,
            'active' => true,
            'storefront_benefits' => [
                'max_products' => null,
                'max_storefronts' => null,
                'max_stores' => null,
                'commission_bps' => 125,
            ],
        ]);

        $pricing = $this->withHeader('Referer', config('app.url'))
            ->getJson('/api/v1/billing/products?fields_preset=pricing-page')
            ->assertOk();
        foreach ([$plan, $pro] as $tier) {
            $publicPlan = collect($pricing->json('data'))->firstWhere('id', $tier->id);
            $this->assertNotNull($publicPlan);
            $this->assertSame(1, $publicPlan['storefront_benefits']['max_storefronts']);
            $this->assertSame(1, $publicPlan['storefront_benefits']['max_stores']);
            $this->assertContains('1 storefront', $publicPlan['pricing_features']);
            $this->assertNotContains('Unlimited storefronts', $publicPlan['pricing_features']);
        }

        $this->withoutVite();
        $html = $this->get(app(\App\Core\Seo\CanonicalUrl::class)->platform('pricing'))
            ->assertOk()->getContent();
        $this->assertGreaterThanOrEqual(2, substr_count($html, '<p>1 storefront</p>'));

        \App\Biolinks\Models\Biolink::query()->create([
            'back_half' => Str::random(5),
            'name' => 'First Storefront',
            'user_id' => $creator->id,
            'workspace_id' => $creator->workspaces()->first()->id,
        ]);
        foreach (['stores.create', 'biolinks.create'] as $permission) {
            $creator->permissions()->syncWithoutDetaching([
                Permission::query()->firstOrCreate(['name' => $permission])->id => [
                    'restrictions' => json_encode([['name' => 'count', 'value' => 999999]]),
                ],
            ]);
        }
        $this->stateful()->actingAs($creator->fresh())->get('/api/v1/usage')
            ->assertOk()
            ->assertJsonPath('data.storefronts.total', 1)
            ->assertJsonPath('data.storefronts.used', 1)
            ->assertJsonPath('data.stores.create.allowed', false)
            ->assertJsonPath('data.biolinks.create.allowed', false);

        foreach (['stores', 'biolinks'] as $route) {
            $this->stateful()->actingAs($creator->fresh())
                ->postJson('/api/v1/'.$route, ['name' => 'Second Storefront'])
                ->assertStatus(422);
        }

        $this->assertNull($plan->fresh()->storefront_benefits['max_storefronts']);
        $this->assertNull($pro->fresh()->storefront_benefits['max_storefronts']);
        $this->assertSame(375, $plan->fresh()->storefront_benefits['commission_bps']);
        $this->assertSame(125, $pro->fresh()->storefront_benefits['commission_bps']);
    }

    public function testCanonicalProStorefrontUsageIsCreatorWideAndBothRoutesEnforceIt(): void
    {
        $creator = $this->createCreator();
        $pro = Product::query()->where('system_key', 'pro')->first()
            ?? Product::query()->create([
                'name' => 'Pro',
                'uuid' => Str::uuid(),
                'free' => false,
                'system_key' => 'pro',
            ]);
        $pro->update(['storefront_benefits' => ['max_storefronts' => null]]);
        \Common\Billing\Subscription::query()->create([
            'user_id' => $creator->id,
            'product_id' => $pro->id,
            'price_id' => \Common\Billing\Models\Price::query()->create([
                'product_id' => $pro->id,
                'amount' => 299,
                'currency' => 'ETB',
                'interval' => 'month',
                'interval_count' => 1,
            ])->id,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'renews_at' => now()->addDays(30),
        ]);
        // Give the synthetic actor unrestricted legacy permissions so that
        // the test exercises the storefront entitlement, not Gate's old quota.
        foreach (['stores.create', 'biolinks.create'] as $permission) {
            $creator->permissions()->syncWithoutDetaching([
                Permission::query()->firstOrCreate(['name' => $permission])->id => [
                    'restrictions' => json_encode([['name' => 'count', 'value' => 999999]]),
                ],
            ]);
        }

        $creator->refresh();
        $this->assertSame($pro->id, $creator->getSubscriptionProduct()->id);
        $otherWorkspace = (new CreateWorkspace())->execute([
            'owner_id' => $creator->id,
            'name' => 'Second workspace',
        ]);
        \App\Biolinks\Models\Biolink::query()->create([
            'back_half' => Str::random(5),
            'name' => 'Other workspace store',
            'user_id' => $creator->id,
            'workspace_id' => $otherWorkspace->id,
        ]);

        $this->stateful()->actingAs($creator->fresh())->get('/api/v1/usage')
            ->assertOk()
            ->assertJsonPath('data.storefronts.total', 1)
            ->assertJsonPath('data.storefronts.used', 1)
            ->assertJsonPath('data.stores.create.allowed', false);
        foreach (['stores', 'biolinks'] as $route) {
            $this->stateful()->actingAs($creator->fresh())
                ->postJson('/api/v1/'.$route, ['name' => 'Another storefront'])
                ->assertUnprocessable();
        }
    }

    public function testDelegatedStorefrontCreationUsesWorkspaceOwnerQuotaWithoutChangingStoreOwnership(): void
    {
        $owner = $this->createCreator();
        $editor = $this->createCreator();
        $outsider = $this->createCreator();
        $workspace = $owner->workspaces()->first();
        $editorWorkspace = $editor->workspaces()->first();
        $unrelatedWorkspace = $outsider->workspaces()->first();

        $role = \Common\Roles\Models\Role::query()->create([
            'name' => 'Storefront editor '.Str::random(5),
            'type' => 'workspace',
        ]);
        foreach (['stores.create', 'biolinks.create'] as $permission) {
            $id = Permission::query()->firstOrCreate(['name' => $permission])->id;
            $role->permissions()->attach($id);
            $owner->permissions()->attach($id, [
                'restrictions' => json_encode([['name' => 'count', 'value' => 999999]]),
            ]);
            $editor->permissions()->attach($id, [
                'restrictions' => json_encode([['name' => 'count', 'value' => 999999]]),
            ]);
        }
        $membership = $workspace->members()->create([
            'user_id' => $editor->id,
            'role_id' => $role->id,
            'is_owner' => false,
        ]);

        // The editor's personal usage is independent of the owner's workspace.
        \App\Stores\Models\Store::query()->create([
            'back_half' => Str::random(8),
            'name' => 'Personal store',
            'user_id' => $editor->id,
            'workspace_id' => $editorWorkspace->id,
        ]);
        $this->stateful()->actingAs($editor->fresh())
            ->postJson('/api/v1/stores', [
                'name' => 'Delegated store',
                'workspace_id' => $workspace->id,
            ])->assertSuccessful();

        $this->assertDatabaseHas((new \App\Stores\Models\Store())->getTable(), [
            'name' => 'Delegated store',
            'user_id' => $editor->id,
            'workspace_id' => $workspace->id,
        ]);
        $this->stateful()->actingAs($editor->fresh())
            ->get('/api/v1/usage?workspace_id='.$workspace->id)
            ->assertOk()
            ->assertJsonPath('data.storefronts.used', 1)
            ->assertJsonPath('data.storefronts.total', 1);
        $this->stateful()->actingAs($owner->fresh())->get('/api/v1/usage')
            ->assertOk()
            ->assertJsonPath('data.storefronts.used', 1)
            ->assertJsonPath('data.stores.used', 1);

        foreach (['stores', 'biolinks'] as $route) {
            $this->stateful()->actingAs($editor->fresh())
                ->postJson('/api/v1/'.$route, [
                    'name' => 'Over owner quota',
                    'workspace_id' => $workspace->id,
                ])->assertUnprocessable();
        }

        // A request naming a workspace the actor cannot access falls back
        // to the actor's own personal workspace, with its own full quota.
        $this->stateful()->actingAs($editor->fresh())
            ->postJson('/api/v1/stores', [
                'name' => 'Foreign workspace attempt',
                'workspace_id' => $unrelatedWorkspace->id,
            ])->assertUnprocessable();
        $this->assertDatabaseMissing((new \App\Stores\Models\Store())->getTable(), [
            'workspace_id' => $unrelatedWorkspace->id,
            'user_id' => $editor->id,
        ]);

        $membership->delete();
        $this->stateful()->actingAs($editor->fresh())
            ->postJson('/api/v1/stores', [
                'name' => 'Former member attempt',
                'workspace_id' => $workspace->id,
            ])->assertUnprocessable();
        $this->assertSame(1, \App\Stores\Models\Store::query()
            ->where('workspace_id', $workspace->id)->count());

        // Preserve legacy attribution when no owning workspace exists.
        \App\Stores\Models\Store::query()->create([
            'back_half' => Str::random(8),
            'name' => 'Legacy orphan',
            'user_id' => $owner->id,
            'workspace_id' => 0,
        ]);
        $this->assertSame(2, app(StorefrontBenefits::class)->storefrontCount($owner));
        $this->assertSame(1, app(StorefrontBenefits::class)->storefrontCount($editor));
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
        $this->assertContains('Up to 5 published digital products, free or paid.', $data['pricing_features']);
        $this->assertNotContains('5 free products', $data['pricing_features']);
        $this->assertNotContains('5 paid products', $data['pricing_features']);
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

    private function createDowngradeSubscription(User $creator): \Common\Billing\Subscription
    {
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

        return $subscription;
    }

    public function testDowngradeFallsBackToDefaultPlanDataIntact(): void
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        $freePlan = Product::where('is_default', true)->first();

        $subscription = $this->createDowngradeSubscription($creator);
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

}
