<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Demo\Console\SeedDemoData;
use App\Entitlements\Entitlements;
use App\Models\User;
use App\Payments\Chapa\ChapaMerchantProfiles;
use App\Payments\Chapa\ChapaProfileField;
use App\Payments\Chapa\ChapaProfileMode;
use App\Payments\Chapa\ProCheckoutPrices;
use App\Payments\Models\ChapaSubscriptionNotice;
use App\Payments\Models\PaymentTransaction;
use App\Payments\Notifications\ChapaProActivatedNotification;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

final class ChapaDemoProCheckoutTest extends TestCase
{
    use DatabaseTransactions;

    public function testDemoPricesAndEntitlementsMatchThePricingEndpointAndBothCheckoutAmounts(): void
    {
        $plan = $this->demoProPlan();
        $monthly = ProCheckoutPrices::monthly($plan);
        $annual = ProCheckoutPrices::annual($plan);
        $this->assertNotNull($monthly);
        $this->assertNotNull($annual);
        $this->configureProvider();

        $pricingResponse = $this->withHeader('Referer', config('app.url'))
            ->getJson('/api/v1/billing/products?fields_preset=pricing-page')
            ->assertOk();
        $publicPlan = collect($pricingResponse->json('data'))->firstWhere('system_key', 'pro');
        $this->assertNotNull($publicPlan);
        $this->assertEquals(
            app(Entitlements::class)->benefitsFor($plan),
            $publicPlan['storefront_benefits'],
        );
        $this->assertSame(1, $publicPlan['storefront_benefits']['max_storefronts']);
        $this->assertSame(21474836480, $publicPlan['storefront_benefits']['max_upload_bytes']);
        $this->assertContains('One storefront', $publicPlan['feature_list']);

        foreach ([
            [$monthly, 299, 'month'],
            [$annual, 2699, 'year'],
        ] as [$price, $expectedAmount, $interval]) {
            $publicPrice = collect($publicPlan['prices'])->firstWhere('id', $price->id);
            $this->assertNotNull($publicPrice);
            $this->assertSame((float) $expectedAmount, (float) $publicPrice['amount']);
            $this->assertSame('ETB', $publicPrice['currency']);
            $this->assertSame($interval, $publicPrice['interval']);
            $this->assertSame(1, $publicPrice['interval_count']);

            $buyer = User::factory()->create();
            $this->authenticate($buyer);
            $response = $this->checkout($plan, $price)->assertOk();
            $reference = $response->json('tx_ref');
            $transaction = PaymentTransaction::query()->where('tx_ref', $reference)->sole();

            $this->assertSame('pending', $transaction->status);
            $this->assertSame(number_format((float) $expectedAmount, 2, '.', ''), $transaction->amount);
            $this->assertSame($price->id, $transaction->verification_data['price_id']);
            $this->assertSame($plan->id, $transaction->verification_data['product_id']);
            Http::assertSent(fn ($request): bool => $request->url() === 'https://api.chapa.co/v1/transaction/initialize'
                && $request['amount'] === number_format((float) $expectedAmount, 2, '.', '')
                && $request['currency'] === 'ETB');
        }
    }

    public function testVerifiedActivationAndRenewalCallbacksAreIdempotent(): void
    {
        $this->travelTo('2026-01-15 12:00:00');
        $plan = $this->demoProPlan();
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->assertNotNull($monthly);
        $this->configureProvider(fn ($request) => $this->successfulVerification($request->url()));

        $buyer = User::factory()->create();
        $this->authenticate($buyer);
        $reference = $this->checkout($plan, $monthly)->assertOk()->json('tx_ref');

        $this->get('/billing/chapa/callback/'.$reference)->assertNoContent();
        $payment = PaymentTransaction::query()->where('tx_ref', $reference)->sole();
        $subscription = Subscription::query()->where('user_id', $buyer->id)->sole();
        $this->assertSame('paid', $payment->status);
        $this->assertSame('active', $subscription->gateway_status);
        $this->assertSame(1, $subscription->invoices()->count());
        $this->assertSame(29900, $subscription->invoices()->sole()->amount_paid);
        $this->assertTrue($subscription->renews_at->equalTo(now()->addMonth()));

        $this->get('/billing/chapa/callback/'.$reference)->assertNoContent();
        $this->assertSame(1, $subscription->fresh()->invoices()->count());
        Notification::assertSentToTimes($buyer, ChapaProActivatedNotification::class, 1);
        Http::assertSent(fn ($request): bool => $request->url() === 'https://api.chapa.co/v1/transaction/verify/'.$reference);

        $this->travelTo('2026-02-15 12:00:00');
        $renewalReference = $this->checkout($plan, $monthly)->assertOk()->json('tx_ref');
        $renewal = PaymentTransaction::query()->where('tx_ref', $renewalReference)->sole();
        $this->assertSame('subscription_renewal', $renewal->purpose);

        $this->get('/billing/chapa/callback/'.$renewalReference)->assertNoContent();
        $this->get('/billing/chapa/callback/'.$renewalReference)->assertNoContent();

        $subscription->refresh();
        $this->assertSame('paid', $renewal->fresh()->status);
        $this->assertNotSame($payment->gateway_transaction_id, $renewal->fresh()->gateway_transaction_id);
        $this->assertSame(2, $subscription->invoices()->count());
        $this->assertSame(29900, $subscription->invoices()->latest('id')->firstOrFail()->amount_paid);
        $this->assertTrue($subscription->renews_at->equalTo(now()->addMonth()));
        $this->assertSame(2, ChapaSubscriptionNotice::query()
            ->where('subscription_id', $subscription->id)->count());
        Notification::assertSentToTimes($buyer, ChapaProActivatedNotification::class, 2);
        Http::assertSent(fn ($request): bool => $request->url() === 'https://api.chapa.co/v1/transaction/verify/'.$renewalReference);
        $this->travelBack();
    }

    public function testCallbackRejectsAnAmountThatDoesNotMatchTheServerVerifiedPayment(): void
    {
        $plan = $this->demoProPlan();
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->assertNotNull($monthly);
        $this->configureProvider(fn ($request) => Http::response([
            'status' => 'success',
            'data' => [
                'merchant_reference' => basename($request->url()),
                'amount' => 298,
                'currency' => 'ETB',
                'status' => 'SUCCESS',
                'chapa_reference' => 'sandbox-mismatch-fixture',
            ],
        ]));

        $buyer = User::factory()->create();
        $this->authenticate($buyer);
        $reference = $this->checkout($plan, $monthly)->assertOk()->json('tx_ref');

        $this->get('/billing/chapa/callback/'.$reference)->assertNoContent();

        $payment = PaymentTransaction::query()->where('tx_ref', $reference)->sole();
        $subscription = Subscription::query()->where('user_id', $buyer->id)->sole();
        $this->assertSame('failed', $payment->status);
        $this->assertSame('amount_mismatch', $payment->verification_data['failure_reason']);
        $this->assertSame('pending', $subscription->gateway_status);
        $this->assertSame(0, $subscription->invoices()->count());
        Notification::assertNothingSent();
        Http::assertSent(fn ($request): bool => $request->url() === 'https://api.chapa.co/v1/transaction/verify/'.$reference);
    }

    public function testCallbackRejectsAProviderReferenceThatDoesNotMatchTheCheckout(): void
    {
        $plan = $this->demoProPlan();
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->assertNotNull($monthly);
        $this->configureProvider(fn () => Http::response([
            'status' => 'success',
            'data' => [
                'merchant_reference' => 'another-sandbox-reference',
                'amount' => 299,
                'currency' => 'ETB',
                'status' => 'SUCCESS',
                'chapa_reference' => 'sandbox-reference-mismatch-fixture',
            ],
        ]));

        $buyer = User::factory()->create();
        $this->authenticate($buyer);
        $reference = $this->checkout($plan, $monthly)->assertOk()->json('tx_ref');

        $this->get('/billing/chapa/callback/'.$reference)->assertNoContent();

        $payment = PaymentTransaction::query()->where('tx_ref', $reference)->sole();
        $subscription = Subscription::query()->where('user_id', $buyer->id)->sole();
        $this->assertSame('failed', $payment->status);
        $this->assertSame('transaction_reference_mismatch', $payment->verification_data['failure_reason']);
        $this->assertSame('pending', $subscription->gateway_status);
        $this->assertSame(0, $subscription->invoices()->count());
        Notification::assertNothingSent();
        Http::assertSent(fn ($request): bool => $request->url() === 'https://api.chapa.co/v1/transaction/verify/'.$reference);
    }

    public function testCallbackRejectsACurrencyThatDoesNotMatchTheCheckout(): void
    {
        $plan = $this->demoProPlan();
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->assertNotNull($monthly);
        $this->configureProvider(fn ($request) => Http::response([
            'status' => 'success',
            'data' => [
                'merchant_reference' => basename($request->url()),
                'amount' => 299,
                'currency' => 'USD',
                'status' => 'SUCCESS',
                'chapa_reference' => 'sandbox-currency-mismatch-fixture',
            ],
        ]));

        $buyer = User::factory()->create();
        $this->authenticate($buyer);
        $reference = $this->checkout($plan, $monthly)->assertOk()->json('tx_ref');

        $this->get('/billing/chapa/callback/'.$reference)->assertNoContent();

        $payment = PaymentTransaction::query()->where('tx_ref', $reference)->sole();
        $subscription = Subscription::query()->where('user_id', $buyer->id)->sole();
        $this->assertSame('failed', $payment->status);
        $this->assertSame('currency_mismatch', $payment->verification_data['failure_reason']);
        $this->assertSame('pending', $subscription->gateway_status);
        $this->assertSame(0, $subscription->invoices()->count());
        Notification::assertNothingSent();
        Http::assertSent(fn ($request): bool => $request->url() === 'https://api.chapa.co/v1/transaction/verify/'.$reference);
    }

    public function testCheckoutUsesTheActiveTestProfileAndNeverTheConfiguredLiveProfile(): void
    {
        $plan = $this->demoProPlan();
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->assertNotNull($monthly);
        $testSecret = 'CHASECK_TEST-demo-pro-fixture';
        $liveSecret = 'CHASECK-demo-pro-live-fixture';
        settings()->save([
            'billing.chapa.active_mode' => 'test',
            'billing.chapa.enable' => 'true',
            'billing.chapa.subscriptions_enabled' => 'true',
            ChapaMerchantProfiles::key(ChapaProfileMode::Test, ChapaProfileField::SecretKey) => $testSecret,
            ChapaMerchantProfiles::key(ChapaProfileMode::Live, ChapaProfileField::SecretKey) => $liveSecret,
        ]);
        Notification::fake();
        Http::preventStrayRequests();
        Http::fake([
            'https://api.chapa.co/v1/transaction/initialize' => Http::response([
                'status' => 'success',
                'data' => ['checkout_url' => 'https://checkout.chapa.global/demo-pro-test-profile'],
            ]),
        ]);

        $this->authenticate(User::factory()->create());
        $this->checkout($plan, $monthly)->assertOk();

        $this->assertSame('test', app(ChapaMerchantProfiles::class)->activeMode());
        Http::assertSent(fn ($request): bool => $request->hasHeader('Authorization', 'Bearer '.$testSecret));
        Http::assertNotSent(fn ($request): bool => $request->hasHeader('Authorization', 'Bearer '.$liveSecret));
        Http::assertSent(fn ($request): bool => $request->url() === 'https://api.chapa.co/v1/transaction/initialize'
            && $request['amount'] === '299.00');
    }

    private function demoProPlan(): Product
    {
        Product::query()->where('system_key', 'pro')->update([
            'system_key' => null,
            'name' => 'Existing Pro fixture',
        ]);

        foreach ([
            'links.create',
            'qr_codes.create',
            'custom_pages.create',
            'folders.create',
            'link_overlays.create',
            'tracking_pixels.create',
        ] as $permission) {
            Permission::query()->firstOrCreate(['name' => $permission]);
        }

        $seeder = new class extends SeedDemoData
        {
            public function seedProPlan(): void
            {
                $this->generateProPlan();
            }
        };
        $seeder->seedProPlan();

        $plan = Product::query()->where('system_key', 'pro')->sole();
        $plan->update(['active' => true]);

        return $plan->fresh();
    }

    private function configureProvider(?callable $verify = null): void
    {
        settings()->save([
            'billing.chapa.active_mode' => 'test',
            'billing.chapa.enable' => 'true',
            'billing.chapa.subscriptions_enabled' => 'true',
            ChapaMerchantProfiles::key(ChapaProfileMode::Test, ChapaProfileField::SecretKey) => 'CHASECK_TEST-demo-pro-fixture',
        ]);
        Notification::fake();
        Http::preventStrayRequests();
        Http::fake([
            'https://api.chapa.co/v1/transaction/initialize' => Http::response([
                'status' => 'success',
                'data' => ['checkout_url' => 'https://checkout.chapa.global/demo-pro-fixture'],
            ]),
            'https://api.chapa.co/v1/transaction/verify/*' => $verify
                ?? Http::response(['message' => 'Payment not paid yet'], 404),
        ]);
    }

    private function successfulVerification(string $url)
    {
        return Http::response([
            'status' => 'success',
            'data' => [
                'tx_ref' => basename($url),
                'amount' => '299.00',
                'currency' => 'ETB',
                'status' => 'success',
                'chapa_reference' => 'sandbox-'.basename($url),
            ],
        ]);
    }

    private function authenticate(User $user): void
    {
        $this->withSession(['_token' => 'demo-pro-chapa-csrf'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'demo-pro-chapa-csrf')
            ->actingAs($user);
    }

    private function checkout(Product $plan, Price $price): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/v1/billing/chapa/checkout', [
            'product_id' => $plan->id,
            'price_id' => $price->id,
        ]);
    }
}
