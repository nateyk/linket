<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Payments\Chapa\ProCheckoutPrices;
use App\Payments\ChapaPaymentFulfillment;
use App\Payments\Models\PaymentTransaction;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Products\CrupdateProduct;
use Common\Billing\Subscription;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

final class ChapaAnnualProCheckoutTest extends TestCase
{
    use DatabaseTransactions;

    public function testExplicitAnnualPriceIsRequiredAndCheckoutUsesTheFullConfiguredAmount(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $plan->update(['active' => true, 'chapa_annual_price_id' => null]);
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->assertNotNull($monthly);

        $historical = $plan->prices()->create([
            'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1,
            'amount' => 3500, 'default' => false,
        ]);
        $this->assertNull(ProCheckoutPrices::annual($plan->fresh()));
        $this->configureProvider();
        $buyer = User::factory()->create();
        $this->authenticate($buyer);
        $this->checkout($plan, $historical)->assertConflict();
        Http::assertNothingSent();

        $annual = $this->configureAnnual($plan, $monthly, $historical);
        $this->assertSame($annual->id, ProCheckoutPrices::annual($plan->fresh())->id);

        $this->checkout($plan, $historical)->assertConflict();
        $response = $this->checkout($plan, $annual)->assertOk();
        $reference = $response->json('tx_ref');
        $this->checkout($plan, $annual)->assertOk()->assertJsonPath('tx_ref', $reference);
        $this->checkout($plan, $monthly)->assertConflict();
        $this->assertSame('pending', PaymentTransaction::query()->where('tx_ref', $reference)->sole()->status);
        $this->assertCount(1, Http::recorded(fn ($request) => str_ends_with($request->url(), '/transaction/initialize')));
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/transaction/initialize')
            && $request['amount'] === '5000.00');
        $transaction = PaymentTransaction::query()->where('tx_ref', $reference)->sole();
        $this->assertSame($annual->id, $transaction->verification_data['price_id']);

        $this->travelTo(now()->startOfSecond());
        app(ChapaPaymentFulfillment::class)->fulfill($transaction, ['data' => [
            'status' => 'success', 'tx_ref' => $reference, 'amount' => '5000.00',
            'currency' => 'ETB',
        ]]);
        $subscription = Subscription::query()->where('user_id', $buyer->id)->sole();
        $this->assertSame($annual->id, $subscription->price_id);
        $this->assertTrue($subscription->renews_at->equalTo(now()->addYear()));
        $this->assertSame(500000, $subscription->invoices()->sole()->amount_paid);
        $this->getJson('/api/v1/billing/chapa/history')
            ->assertOk()->assertJsonPath('pro_plan.billing_period', 'year')
            ->assertJsonPath('pro_plan.renewal_price_cents', 500000)
            ->assertJsonPath('pro_plan.price_id', $annual->id);
        $this->travelBack();
    }

    public function testSingleExistingAnnualPriceRequiresExplicitPublication(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $plan->update(['chapa_annual_price_id' => null]);
        $monthly = ProCheckoutPrices::monthly($plan);
        $historical = $plan->prices()->create([
            'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1,
            'amount' => 2500, 'default' => false,
        ]);
        $data = [
            'name' => $plan->name, 'free' => false, 'active' => true,
            'prices' => [
                ['id' => $monthly->id, 'amount' => $monthly->amount, 'currency' => 'ETB', 'interval' => 'month', 'interval_count' => 1],
                ['id' => $historical->id, 'amount' => $historical->amount, 'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1],
            ],
        ];
        $action = app(CrupdateProduct::class);
        $this->assertNull(ProCheckoutPrices::annual($plan->fresh()));
        $action->execute($data, $plan, false);
        $this->assertNull(ProCheckoutPrices::annual($plan->fresh()));

        $action->execute([...$data, 'publish_annual_price_id' => $historical->id], $plan->fresh(), false);
        $annual = ProCheckoutPrices::annual($plan->fresh());
        $this->assertSame($historical->id, $annual->id);
        $this->assertEquals(2500, $annual->amount);
        $this->assertSame($monthly->id, ProCheckoutPrices::monthly($plan->fresh())->id);
    }

    public function testCreatingOrEditingAnUnpublishedAnnualPriceDoesNotPublishIt(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $plan->update(['chapa_annual_price_id' => null]);
        $monthly = ProCheckoutPrices::monthly($plan);
        $annual = $plan->prices()->create([
            'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1,
            'amount' => 2500, 'default' => false,
        ]);
        $data = [
            'name' => $plan->name, 'free' => false, 'active' => true,
            'prices' => [
                ['id' => $monthly->id, 'amount' => $monthly->amount, 'currency' => 'ETB', 'interval' => 'month', 'interval_count' => 1],
                ['id' => $annual->id, 'amount' => 2600, 'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1],
                ['amount' => 2700, 'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1],
            ],
        ];

        app(CrupdateProduct::class)->execute($data, $plan, false);

        $this->assertNull(ProCheckoutPrices::annual($plan->fresh()));
        $this->assertEquals(2600, $annual->fresh()->amount);
    }

    public function testAmbiguousExistingAnnualPricesRequireAnExplicitSelection(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $plan->update(['chapa_annual_price_id' => null]);
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->assertNotNull($monthly);
        $first = $plan->prices()->create([
            'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1,
            'amount' => 2500, 'default' => false,
        ]);
        $second = $plan->prices()->create([
            'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1,
            'amount' => 3500, 'default' => false,
        ]);
        $data = [
            'name' => $plan->name, 'free' => false, 'active' => true,
            'prices' => array_map(fn (Price $price) => $price->only(['id', 'amount', 'currency', 'interval', 'interval_count']), [$monthly, $first, $second]),
        ];
        $action = app(CrupdateProduct::class);
        $action->execute($data, $plan, false);
        $this->assertNull(ProCheckoutPrices::annual($plan->fresh()));
        $action->execute([...$data, 'publish_annual_price_id' => $first->id], $plan->fresh(), false);
        $this->assertSame($first->id, ProCheckoutPrices::annual($plan->fresh())->id);
    }

    public function testAbandonedMonthlyCheckoutCanSwitchToAnnualAfterProviderCancellation(): void
    {
        $this->configureProvider(cancelSucceeds: true);
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $monthly = ProCheckoutPrices::monthly($plan);
        $annual = $plan->prices()->create([
            'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1,
            'amount' => 2500, 'default' => false,
        ]);
        $plan->update(['active' => true, 'chapa_annual_price_id' => $annual->id]);
        $this->authenticate(User::factory()->create());
        $oldRef = $this->checkout($plan, $monthly)->assertOk()->json('tx_ref');
        $newRef = $this->checkout($plan, $annual)->assertOk()->json('tx_ref');

        $this->assertNotSame($oldRef, $newRef);
        $this->assertSame('failed', PaymentTransaction::query()->where('tx_ref', $oldRef)->sole()->status);
        $this->assertSame('pending', PaymentTransaction::query()->where('tx_ref', $newRef)->sole()->status);
        $this->assertSame($annual->id, PaymentTransaction::query()->where('tx_ref', $newRef)->sole()->verification_data['price_id']);
        Http::assertSent(fn ($request) => $request->method() === 'PUT' && str_ends_with($request->url(), '/cancel/'.$oldRef));
        Http::assertSent(fn ($request) => str_ends_with($request->url(), '/transaction/initialize') && $request['amount'] === '2500.00');
    }

    public function testPreviouslyPaidCheckoutIsFulfilledInsteadOfStartingAnotherCharge(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $plan->update(['active' => true]);
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->configureProvider(fn ($request) => Http::response([
            'status' => 'success',
            'data' => [
                'status' => 'success', 'tx_ref' => basename($request->url()),
                'amount' => number_format($monthly->amount, 2, '.', ''), 'currency' => 'ETB',
            ],
        ]));
        $buyer = User::factory()->create();
        $this->authenticate($buyer);
        $reference = $this->checkout($plan, $monthly)->assertOk()->json('tx_ref');
        $this->checkout($plan, $monthly)->assertConflict();
        $this->assertSame('paid', PaymentTransaction::query()->where('tx_ref', $reference)->sole()->status);
        $this->assertSame('active', Subscription::query()->where('user_id', $buyer->id)->sole()->gateway_status);
        $this->assertCount(1, Http::recorded(fn ($request) => str_ends_with($request->url(), '/transaction/initialize')));
        Http::assertNotSent(fn ($request) => $request->method() === 'PUT');
    }

    public function testUnknownProviderReferenceDoesNotReleaseCheckoutLock(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $plan->update(['active' => true]);
        $monthly = ProCheckoutPrices::monthly($plan);
        $this->configureProvider(fn () => Http::response(['message' => 'Transaction not found'], 404), true);
        $this->authenticate(User::factory()->create());
        $reference = $this->checkout($plan, $monthly)->assertOk()->json('tx_ref');

        $this->checkout($plan, $monthly)->assertConflict();
        $this->assertSame('pending', PaymentTransaction::query()->where('tx_ref', $reference)->sole()->status);
        $this->assertCount(1, Http::recorded(fn ($request) => str_ends_with($request->url(), '/transaction/initialize')));
        Http::assertNotSent(fn ($request) => $request->method() === 'PUT');
    }

    private function configureAnnual(Product $plan, Price $monthly, Price $historical): Price
    {
        $newAnnual = $plan->prices()->create([
            'amount' => 5000, 'currency' => 'ETB', 'interval' => 'month', 'interval_count' => 12, 'default' => false,
        ]);
        $data = [
            'name' => $plan->name,
            'free' => false,
            'active' => true,
            'publish_annual_price_id' => $newAnnual->id,
            'prices' => [
                ['id' => $monthly->id, 'amount' => $monthly->amount, 'currency' => 'ETB', 'interval' => 'month', 'interval_count' => 1],
                ['id' => $historical->id, 'amount' => $historical->amount, 'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1],
                ['id' => $newAnnual->id, 'amount' => 5000, 'currency' => 'ETB', 'interval' => 'month', 'interval_count' => 12],
            ],
        ];
        $updated = app(CrupdateProduct::class)->execute($data, $plan, false);

        return ProCheckoutPrices::annual($updated->fresh());
    }

    private function configureProvider(?callable $verify = null, bool $cancelSucceeds = false): void
    {
        config(['services.chapa.secret' => 'CHASECK_TEST-annual-pro-fixture']);
        settings()->save(['billing.chapa.enable' => 'true', 'billing.chapa.subscriptions_enabled' => 'true']);
        Notification::fake();
        Http::preventStrayRequests();
        Http::fake([
            'https://api.chapa.co/v1/transaction/verify/*' => $verify ?? Http::response(['message' => 'Payment not paid yet'], 404),
            'https://api.chapa.co/v1/transaction/cancel/*' => $cancelSucceeds
                ? Http::response(['status' => 'success'])
                : Http::response(['status' => 'failed'], 409),
            'https://api.chapa.co/v1/transaction/initialize' => Http::response([
                'status' => 'success', 'data' => ['checkout_url' => 'https://checkout.chapa.global/annual-pro'],
            ]),
        ]);
    }

    private function authenticate(User $user): void
    {
        $this->withSession(['_token' => 'annual-pro-csrf'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'annual-pro-csrf')
            ->actingAs($user);
    }

    private function checkout(Product $plan, Price $price): \Illuminate\Testing\TestResponse
    {
        return $this->postJson('/api/v1/billing/chapa/checkout', [
            'product_id' => $plan->id, 'price_id' => $price->id,
        ]);
    }
}
