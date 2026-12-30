<?php

namespace Tests\Feature;

use App\Models\User;
use App\Payments\Chapa\ProCheckoutPrices;
use App\Payments\Models\PaymentTransaction;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminPlanManagementTest extends TestCase
{
    use DatabaseTransactions;

    public function testAdminUpdatesFreePlanBenefitsAndWritesAudit(): void
    {
        $admin = $this->createAdmin();
        $free = $this->freePlan();

        $this->stateful()->actingAs($admin)->putJson("/api/v1/billing/products/{$free->id}", [
            'name' => $free->name,
            'free' => true,
            'is_default' => true,
            'active' => true,
            'storefront_benefits' => [...($free->storefront_benefits ?? []), 'commission_bps' => 150],
        ])->assertOk()->assertJsonPath('data.storefront_benefits.commission_bps', 150);

        $this->assertDatabaseHas('plan_change_audits', ['product_id' => $free->id, 'actor_id' => $admin->id]);
    }

    public function testPlanSubscriberAndAuditEndpointsRequirePlanManagementPermission(): void
    {
        $admin = $this->createAdmin();
        $creator = User::factory()->create();
        $pro = $this->proPlan();
        $price = Price::query()->where('product_id', $pro->id)->firstOrFail();
        Subscription::query()->create([
            'user_id' => $creator->id, 'product_id' => $pro->id, 'price_id' => $price->id,
            'gateway_name' => 'chapa', 'gateway_status' => 'active', 'renews_at' => now()->addMonth(),
        ]);

        $this->stateful()->actingAs($admin)
            ->getJson("/api/v1/admin/billing/products/{$pro->id}/subscribers")
            ->assertOk()->assertJsonPath('data.total', 1)->assertJsonPath('data.data.0.user.id', $creator->id);
        $this->getJson("/api/v1/admin/billing/products/{$pro->id}/audit")->assertOk();

        $this->stateful()->actingAs(User::factory()->create())
            ->getJson("/api/v1/admin/billing/products/{$pro->id}/subscribers")->assertForbidden();
    }

    public function testUnauthorizedUserCannotManageOrArchivePlans(): void
    {
        $free = $this->freePlan();

        $this->stateful()->actingAs(User::factory()->create())
            ->putJson("/api/v1/billing/products/{$free->id}", ['name' => 'Changed'])
            ->assertForbidden();

        $this->stateful()->actingAs($this->createAdmin())
            ->deleteJson("/api/v1/billing/products/{$free->id}")
            ->assertUnprocessable();
    }

    public function testAdminCanUpdatePlanLimitsWithoutChangingConfiguredRates(): void
    {
        $admin = $this->createAdmin();
        $pro = $this->proPlan();
        $pro->update(['storefront_benefits' => [
            'commission_bps' => 275,
            'platform_fee_percent' => 2.75,
            'max_products' => 3,
            'max_courses' => 1,
            'max_upload_bytes' => 500,
            'max_private_storage_bytes' => 1000,
            'course_creation_enabled' => false,
        ]]);

        $this->stateful()->actingAs($admin)->putJson("/api/v1/billing/products/{$pro->id}", [
            'name' => $pro->name,
            'storefront_benefits' => [
                'max_products' => 9,
                'max_courses' => 4,
                'max_private_storage_bytes' => 0,
                'course_creation_enabled' => true,
            ],
        ])->assertOk()
            ->assertJsonPath('data.storefront_benefits.max_products', 9)
            ->assertJsonPath('data.storefront_benefits.max_courses', 4)
            ->assertJsonPath('data.storefront_benefits.max_private_storage_bytes', 0)
            ->assertJsonPath('data.storefront_benefits.commission_bps', 275)
            ->assertJsonPath('data.storefront_benefits.platform_fee_percent', 2.75);

        $benefits = $pro->fresh()->storefront_benefits;
        $this->assertSame(275, $benefits['commission_bps']);
        $this->assertSame(2.75, $benefits['platform_fee_percent']);
        $this->assertSame(500, $benefits['max_upload_bytes']);
        $this->assertSame(0, $benefits['max_private_storage_bytes']);
    }

    public function testAdminStorefrontCapUpdatesDoNotLeaveStaleLegacyAliases(): void
    {
        $admin = $this->createAdmin();
        $custom = Product::query()->create([
            'uuid' => Str::uuid(),
            'name' => 'Custom paid plan',
            'free' => false,
            'storefront_benefits' => ['max_stores' => 4, 'commission_bps' => 175],
        ]);

        $this->stateful()->actingAs($admin)->putJson("/api/v1/billing/products/{$custom->id}", [
            'name' => $custom->name,
            'storefront_benefits' => ['max_storefronts' => 7],
        ])->assertOk()
            ->assertJsonPath('data.storefront_benefits.max_storefronts', 7)
            ->assertJsonPath('data.storefront_benefits.max_stores', 7);
        $this->assertSame(7, $custom->fresh()->storefront_benefits['max_stores']);

        $this->stateful()->actingAs($admin)->putJson("/api/v1/billing/products/{$custom->id}", [
            'name' => $custom->name,
            'storefront_benefits' => ['max_storefronts' => null],
        ])->assertOk()
            ->assertJsonPath('data.storefront_benefits.max_storefronts', null)
            ->assertJsonPath('data.storefront_benefits.max_stores', null)
            ->assertJsonPath('data.storefront_benefits.commission_bps', 175);
        $this->assertNull($custom->fresh()->storefront_benefits['max_stores']);
    }

    public function testAdminCanSetCombinedPrivateStorageToUnlimited(): void
    {
        $admin = $this->createAdmin();
        $pro = $this->proPlan();
        $pro->update(['storefront_benefits' => [
            'max_upload_bytes' => 500,
            'max_private_storage_bytes' => 1000,
        ]]);

        $this->stateful()->actingAs($admin)->putJson("/api/v1/billing/products/{$pro->id}", [
            'name' => $pro->name,
            'storefront_benefits' => ['max_private_storage_bytes' => null],
        ])->assertOk()
            ->assertJsonPath('data.storefront_benefits.max_private_storage_bytes', null);

        $benefits = $pro->fresh()->storefront_benefits;
        $this->assertNull($benefits['max_private_storage_bytes']);
        $this->assertSame(500, $benefits['max_upload_bytes']);
    }

    public function testAdminCannotSaveNegativePlanLimitsOrPrices(): void
    {
        $admin = $this->createAdmin();
        $pro = $this->proPlan();
        $price = $pro->prices()->where('interval', 'month')->firstOrFail();
        $originalBenefits = $pro->storefront_benefits;
        $originalAmount = (float) $price->amount;

        $this->stateful()->actingAs($admin)->putJson("/api/v1/billing/products/{$pro->id}", [
            'name' => $pro->name,
            'storefront_benefits' => [
                'max_products' => -1,
                'max_courses' => -1,
                'max_private_storage_bytes' => -1,
            ],
            'prices' => [[
                'id' => $price->id,
                'amount' => 0,
                'currency' => 'ETB',
                'interval' => 'month',
                'interval_count' => 1,
            ]],
        ])->assertUnprocessable()
            ->assertJsonValidationErrors([
                'storefront_benefits.max_products',
                'storefront_benefits.max_courses',
                'storefront_benefits.max_private_storage_bytes',
                'prices.0.amount',
            ]);

        $this->assertSame($originalBenefits, $pro->fresh()->storefront_benefits);
        $this->assertSame($originalAmount, (float) $price->fresh()->amount);
    }

    public function testPendingProPaymentSnapshotsItsPriceAndNewCheckoutUsesTheUpdatedPrice(): void
    {
        $creator = User::factory()->create();
        $pro = $this->proPlan();
        // The admin versions only the price being edited. Select the canonical
        // monthly Pro price rather than an arbitrary historical/annual row.
        $price = $pro->prices()->where('currency', 'ETB')->where('interval', 'month')
            ->where('interval_count', 1)->reorder('default', 'desc')->orderByDesc('id')->firstOrFail();
        $pro->prices()->update(['default' => false]);
        $price->update(['amount' => 500, 'default' => true]);
        $this->stateful()->actingAs($creator);

        $pendingPayment = PaymentTransaction::query()->create([
            'uuid' => (string) Str::uuid(),
            'gateway' => 'chapa',
            'payable_type' => User::class,
            'payable_id' => $creator->id,
            'purpose' => 'subscription_initial',
            'tx_ref' => 'chapa-sub-' . Str::random(10),
            'amount' => 500,
            'currency' => 'ETB',
            'status' => 'pending',
            'buyer_email' => $creator->email,
            'verification_data' => ['price_id' => $price->id, 'product_id' => $pro->id],
        ]);
        $this->stateful()->actingAs($this->createAdmin())->putJson("/api/v1/billing/products/{$pro->id}", [
            'name' => $pro->name,
            'free' => false,
            'active' => true,
            'recommended' => true,
            'hidden' => false,
            'is_default' => false,
            'position' => $pro->position,
            'trial_period_days' => 0,
            'feature_list' => $pro->feature_list,
            'storefront_benefits' => $pro->storefront_benefits,
            'prices' => [[
                'id' => $price->id,
                'amount' => 700,
                'currency' => 'ETB',
                'interval' => 'month',
                'interval_count' => 1,
            ]],
        ])->assertOk();

        $pendingPayment->refresh();
        $this->assertSame(500.0, (float) $pendingPayment->amount);
        $this->assertSame($price->id, $pendingPayment->verification_data['price_id']);
        $this->assertSame(500.0, $price->fresh()->amount);
        $this->assertFalse($price->fresh()->default);
        $this->assertDatabaseHas('prices', ['product_id' => $pro->id, 'amount' => 700, 'default' => true]);
        $this->stateful()->actingAs($creator);
        config()->set('services.chapa.secret', 'CHASECK_TEST-plan-price-fixture');
        \Illuminate\Support\Facades\Http::preventStrayRequests();
        \Illuminate\Support\Facades\Http::fake([
            'https://api.chapa.co/v1/transaction/initialize' => \Illuminate\Support\Facades\Http::response([
                'status' => 'success', 'data' => ['checkout_url' => 'https://checkout.chapa.global/price-fixture'],
            ]),
        ]);
        $this->postJson('/api/v1/billing/chapa/checkout', [
            'product_id' => $pro->id, 'price_id' => $price->id,
        ])->assertConflict();
        \Illuminate\Support\Facades\Http::assertNothingSent();
        $currentPrice = $pro->prices()->where('default', true)->firstOrFail();
        $this->assertNotSame($price->id, $currentPrice->id);
        $this->postJson('/api/v1/billing/chapa/checkout', [
            'product_id' => $pro->id, 'price_id' => $currentPrice->id,
        ])->assertOk()->assertJsonPath('checkout_url', 'https://checkout.chapa.global/price-fixture');
        \Illuminate\Support\Facades\Http::assertSent(fn ($request) => $request['amount'] === '700.00');
        $this->assertSame(500.0, (float) $pendingPayment->fresh()->amount);
        $this->assertSame('pending', $pendingPayment->fresh()->status);
    }

    public function testAddingMonthlyPriceMakesItCurrentAndPreservesExistingSubscribers(): void
    {
        $admin = $this->createAdmin();
        $creator = User::factory()->create();
        $pro = $this->proPlan();
        $oldPrice = $pro->prices()->where('currency', 'ETB')->where('interval', 'month')
            ->where('interval_count', 1)->reorder('default', 'desc')->orderByDesc('id')->firstOrFail();
        $oldPrice->update(['amount' => 500, 'default' => true]);
        $subscription = Subscription::query()->create([
            'user_id' => $creator->id,
            'product_id' => $pro->id,
            'price_id' => $oldPrice->id,
            'gateway_name' => 'chapa',
            'gateway_status' => 'active',
            'renews_at' => now()->addMonth(),
        ]);
        $prices = $pro->prices()->get()->map(fn (Price $price): array => [
            'id' => $price->id,
            'amount' => $price->amount,
            'currency' => $price->currency,
            'interval' => $price->interval,
            'interval_count' => $price->interval_count,
        ])->all();
        $prices[] = [
            'amount' => 299,
            'currency' => 'ETB',
            'interval' => 'month',
            'interval_count' => 1,
        ];

        $this->stateful()->actingAs($admin)->putJson("/api/v1/billing/products/{$pro->id}", [
            'name' => $pro->name,
            'free' => false,
            'active' => true,
            'recommended' => true,
            'hidden' => false,
            'is_default' => false,
            'position' => $pro->position,
            'trial_period_days' => 0,
            'feature_list' => $pro->feature_list,
            'storefront_benefits' => $pro->storefront_benefits,
            'prices' => $prices,
        ])->assertOk();

        $newPrice = $pro->prices()->where('amount', 299)->where('currency', 'ETB')
            ->where('interval', 'month')->where('interval_count', 1)->firstOrFail();
        $this->assertSame($newPrice->id, ProCheckoutPrices::monthly($pro->fresh())?->id);
        $this->assertTrue((bool) $newPrice->fresh()->default);
        $this->assertSame(500.0, (float) $oldPrice->fresh()->amount);
        $this->assertFalse((bool) $oldPrice->fresh()->default);
        $this->assertSame($oldPrice->id, $subscription->fresh()->price_id);
    }

    private function freePlan(): Product
    {
        $plan = Product::query()->where('system_key', 'free')->first()
            ?? Product::query()->where('free', true)->first();
        if (!$plan) {
            return Product::query()->create([
                'uuid' => (string) Str::uuid(), 'name' => 'Free', 'free' => true, 'is_default' => true,
                'active' => true, 'system_key' => 'free', 'storefront_benefits' => ['free_verified_sales' => 10, 'commission_bps' => 0],
            ]);
        }
        $plan->update(['system_key' => 'free', 'name' => 'Free', 'free' => true, 'is_default' => true, 'active' => true,
            'storefront_benefits' => ['free_verified_sales' => 10, 'commission_bps' => 0]]);
        return $plan;
    }

    private function proPlan(): Product
    {
        $plan = Product::query()->where('system_key', 'pro')->first();
        if (!$plan) {
            $plan = Product::query()->create([
                'uuid' => (string) Str::uuid(), 'name' => 'Pro', 'free' => false, 'active' => true,
                'system_key' => 'pro', 'storefront_benefits' => ['free_verified_sales' => 0, 'commission_bps' => 0],
            ]);
        }
        $plan->update(['active' => true]);
        if (!Price::query()->where('product_id', $plan->id)->where('currency', 'ETB')->where('interval', 'month')->where('interval_count', 1)->exists()) {
            Price::query()->create(['product_id' => $plan->id, 'amount' => 500, 'currency' => 'ETB', 'interval' => 'month', 'interval_count' => 1, 'default' => true]);
        }
        return $plan;
    }

    private function createAdmin(): User
    {
        $admin = User::factory()->create();
        $admin->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'subscriptions.update']));
        return $admin;
    }

    private function stateful(): static
    {
        return $this->withSession(['_token' => 'plan-test-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'plan-test-token');
    }
}
