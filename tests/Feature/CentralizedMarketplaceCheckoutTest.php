<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Stores\Models\Store;
use App\Storefront\Jobs\SendStorefrontReceipt;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use Common\Files\FileEntry;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

class CentralizedMarketplaceCheckoutTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withHeader('Referer', 'http://localhost');
    }

    public function testPublicProductResourceAllowsPurchaseWhenChapaIsEnabled(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);

        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $store = Store::factory()->create(['workspace_id' => $workspace->id, 'user_id' => $creator->id]);
        $product = $this->createApprovedProduct($creator, $workspace, 3500);
        $product->biolinks()->attach($store->id);

        $response = $this->getJson("/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}");

        $response->assertOk()
            ->assertJsonPath('data.can_buy', true)
            ->assertJsonPath('data.payment_mode', 'chapa')
            ->assertJsonPath('data.checkout_blocker', null)
            ->assertJsonMissingPath('data.verification_quota_exhausted')
            ->assertJsonMissingPath('data.receiving_accounts');
    }

    public function testPublicCheckoutCreatesPlatformChapaOrderAndInitiatesSession(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        config(['store.default_benefits.commission_bps' => 1000]);
        $this->mockPlatformChapaClient('https://checkout.chapa.global/mock-session-42', 'CHP-REF-42');

        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $store = Store::factory()->create(['workspace_id' => $workspace->id, 'user_id' => $creator->id]);
        $product = $this->createApprovedProduct($creator, $workspace, 4500);
        $product->biolinks()->attach($store->id);

        $response = $this->postJson("/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}/checkout", [
            'buyer_name' => 'Sara Buyer',
            'buyer_email' => 'sara@example.test',
            'buyer_phone' => '+251912345678',
        ]);

        $response->assertOk()
            ->assertJsonPath('checkout_url', 'https://checkout.chapa.global/mock-session-42')
            ->assertJsonPath('status', 'pending_payment');

        $orderUuid = $response->json('order_id');
        $order = StorefrontOrder::query()->where('uuid', $orderUuid)->first();
        $this->assertNotNull($order);
        $this->assertSame(StorefrontOrder::COLLECTION_OWNER_PLATFORM_CHAPA, $order->collection_owner);
        $this->assertSame('chapa', $order->payment_gateway);
        $this->assertSame('pending_payment', $order->status);
        $this->assertSame(4500, (int) $order->gross_amount_cents);
        $this->assertGreaterThan(0, (int) $order->platform_fee_cents);
        $this->assertSame((int) $order->gross_amount_cents - (int) $order->platform_fee_cents, (int) $order->creator_earnings_cents);

        $attempt = StorefrontPaymentAttempt::query()->where('order_id', $order->id)->first();
        $this->assertNotNull($attempt);
        $this->assertSame(StorefrontPaymentAttempt::STATUS_PENDING, $attempt->status);
        $this->assertSame('https://checkout.chapa.global/mock-session-42', $attempt->checkout_url);
        $this->assertSame('mock-session-42', $attempt->chapa_reference);
        Http::assertSent(fn (Request $request): bool =>
            $request['phone_number'] === '0912345678'
            && $request['tx_ref'] === $attempt->merchant_reference
            && str_ends_with($request['return_url'], '/storefront/chapa/return/'.$attempt->merchant_reference)
            && str_ends_with($request['callback_url'], '/storefront/chapa/callback/'.$attempt->merchant_reference)
        );
    }

    public function testDirectCheckoutEndpointAlsoRoutesToPlatformChapa(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        $this->mockPlatformChapaClient('https://checkout.chapa.global/direct-session-77', 'CHP-REF-77');

        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $product = $this->createApprovedProduct($creator, $workspace, 2000);

        $response = $this->postJson("/api/v1/digital-products/{$product->id}/checkout", [
            'buyer_name' => 'Abebe Buyer',
            'buyer_email' => 'abebe.direct@example.test',
        ]);

        $response->assertOk()
            ->assertJsonPath('checkout_url', 'https://checkout.chapa.global/direct-session-77')
            ->assertJsonPath('status', 'pending_payment');

        $orderUuid = $response->json('order_id');
        $order = StorefrontOrder::query()->where('uuid', $orderUuid)->first();
        $this->assertNotNull($order);
        $this->assertSame(StorefrontOrder::COLLECTION_OWNER_PLATFORM_CHAPA, $order->collection_owner);
    }

    public function testCheckoutBlockedWhenChapaUnavailable(): void
    {
        config(['services.chapa.secret' => '']);
        settings()->save(['billing.chapa.enable' => false]);

        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $store = Store::factory()->create(['workspace_id' => $workspace->id, 'user_id' => $creator->id]);
        $product = $this->createApprovedProduct($creator, $workspace, 3000);
        $product->biolinks()->attach($store->id);

        $this->getJson("/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}")
            ->assertOk()
            ->assertJsonPath('data.can_buy', false)
            ->assertJsonPath('data.payment_mode', 'unavailable')
            ->assertJsonPath('data.checkout_blocker', 'checkout_unavailable');

        $this->postJson("/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}/checkout", [
            'buyer_name' => 'Blocked Buyer',
            'buyer_email' => 'blocked@example.test',
        ])->assertStatus(503);

        $this->assertSame(0, StorefrontOrder::query()
            ->where('digital_product_id', $product->id)->count());
    }

    public function testExplicitLegacyReceivingAccountCannotOverridePlatformChapa(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        $this->mockPlatformChapaClient('https://checkout.chapa.global/centralized-legacy-override', 'CHP-REF-LEGACY');

        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $store = Store::factory()->create(['workspace_id' => $workspace->id, 'user_id' => $creator->id]);
        $product = $this->createApprovedProduct($creator, $workspace, 1500);
        $product->biolinks()->attach($store->id);

        $response = $this->postJson("/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}/checkout", [
            'buyer_name' => 'Direct Buyer',
            'buyer_email' => 'direct@example.test',
            'creator_payment_method_id' => 99999,
        ]);

        $response->assertOk()
            ->assertJsonPath('checkout_url', 'https://checkout.chapa.global/centralized-legacy-override')
            ->assertJsonPath('status', 'pending_payment');

        $orderUuid = $response->json('order_id');
        $order = StorefrontOrder::query()->where('uuid', $orderUuid)->first();
        $this->assertNotNull($order);
        $this->assertSame('chapa', $order->payment_gateway);
        $this->assertSame(StorefrontOrder::COLLECTION_OWNER_PLATFORM_CHAPA, $order->collection_owner);
        $this->getJson("/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}")
            ->assertOk()
            ->assertJsonMissingPath('data.receiving_accounts');
    }

    public function testInitializationRejectionClosesOrderAndAllowsFreshCheckout(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        Http::preventStrayRequests();
        Http::fake([
            'https://api.chapa.co/v1/transaction/initialize' => Http::sequence()
                ->push(['status' => 'failed'], 422)
                ->push(['status' => 'success', 'data' => ['checkout_url' => 'https://checkout.chapa.co/checkout/payment/retry']]),
        ]);
        [$store, $product] = $this->createStoreProduct();
        $endpoint = "/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}/checkout";
        $buyer = ['buyer_name' => 'Sara Buyer', 'buyer_email' => 'retry@example.test'];

        $this->postJson($endpoint, $buyer)->assertStatus(502);
        $order = StorefrontOrder::query()->whereBelongsTo($product, 'product')->sole();
        $this->assertSame(StorefrontOrder::STATUS_FAILED, $order->status);
        $this->assertSame(StorefrontPaymentAttempt::STATUS_FAILED, $order->paymentAttempts()->sole()->status);
        $this->assertCount(0, $order->entitlements);

        $this->postJson($endpoint, $buyer)->assertOk()
            ->assertJsonPath('checkout_url', 'https://checkout.chapa.co/checkout/payment/retry')
            ->assertJsonMissing(['order_id' => $order->uuid]);
    }

    public function testPendingCheckoutCanBeCancelledAndRetriedWithoutDelivery(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        Queue::fake([SendStorefrontReceipt::class]);
        [$store, $product] = $this->createStoreProduct();
        $reference = null;
        Http::preventStrayRequests();
        Http::fake([
            'https://api.chapa.co/v1/transaction/initialize' => function (Request $request) use (&$reference) {
                $reference = $request['tx_ref'];

                return Http::response(['status' => 'success', 'data' => ['checkout_url' => 'https://checkout.chapa.co/checkout/payment/'.$reference]]);
            },
            'https://api.chapa.co/v1/transaction/verify/*' => Http::response(['status' => 'failed', 'message' => 'Payment not paid yet'], 404),
            'https://api.chapa.co/v1/transaction/cancel/*' => Http::response(['status' => 'success']),
        ]);
        $base = "/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}";
        $buyer = ['buyer_name' => 'Sara Buyer', 'buyer_email' => 'cancel@example.test'];
        $uuid = $this->postJson($base.'/checkout', $buyer)->assertOk()->json('order_id');
        $order = StorefrontOrder::query()->where('uuid', $uuid)->firstOrFail();
        $status = $this->getJson($base.'/orders/'.$uuid.'?tx_ref='.$reference)->assertOk()
            ->assertJsonPath('data.status', StorefrontOrder::STATUS_PENDING)
            ->assertJsonPath('data.payment_provider', null)
            ->assertJsonPath('data.receipt_sent_at', null)
            ->assertJsonPath('data.checkout_url', 'https://checkout.chapa.co/checkout/payment/'.$reference)
            ->assertJsonPath('data.downloads', []);
        $cancelUrl = $status->json('data.cancel_endpoint');

        $this->postJson($cancelUrl, ['tx_ref' => 'wrong-reference'])->assertForbidden();
        $this->postJson($cancelUrl, ['tx_ref' => $reference])->assertOk()
            ->assertJsonPath('data.status', StorefrontOrder::STATUS_CANCELLED)
            ->assertJsonPath('data.checkout_url', null)
            ->assertJsonPath('data.downloads', []);
        $this->assertSame(StorefrontPaymentAttempt::STATUS_EXPIRED, $order->paymentAttempts()->sole()->status);
        Queue::assertNotPushed(SendStorefrontReceipt::class);
        Http::assertSent(fn (Request $request): bool => $request->method() === 'PUT'
            && $request->url() === 'https://api.chapa.co/v1/transaction/cancel/'.$reference);

        $oldReference = $reference;
        $this->postJson($base.'/checkout', $buyer)->assertOk()->assertJsonMissing(['order_id' => $uuid]);
        $this->assertNotSame($oldReference, $reference);
    }

    public function testBrowserReturnVerifiesAndDeliversPaidProductOnce(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        Queue::fake([SendStorefrontReceipt::class]);
        [$store, $product] = $this->createStoreProduct();
        $reference = null;
        Http::preventStrayRequests();
        Http::fake([
            'https://api.chapa.co/v1/transaction/initialize' => function (Request $request) use (&$reference) {
                $reference = $request['tx_ref'];

                return Http::response(['status' => 'success', 'data' => ['checkout_url' => 'https://checkout.chapa.co/checkout/payment/'.$reference]]);
            },
            'https://api.chapa.co/v1/transaction/verify/*' => function () use (&$reference) {
                return Http::response(['status' => 'success', 'data' => [
                    'status' => 'success', 'tx_ref' => $reference, 'amount' => '56.00', 'currency' => 'ETB',
                    'email' => 'payer@example.test',
                ]]);
            },
        ]);
        $base = "/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}";
        $uuid = $this->postJson($base.'/checkout', [
            'buyer_name' => 'Sara Buyer',
            'buyer_email' => 'delivery@example.test',
        ])->assertOk()->json('order_id');

        $returnPath = "/storefront/chapa/return/{$reference}";
        $this->get($returnPath)->assertRedirect("/{$store->back_half}/products/{$product->id}/orders/{$uuid}/success?tx_ref={$reference}");
        $this->get($returnPath)->assertRedirect();

        $status = $this->getJson($base.'/orders/'.$uuid.'?tx_ref='.$reference)->assertOk()
            ->assertJsonPath('data.status', StorefrontOrder::STATUS_COMPLETED)
            ->assertJsonPath('data.buyer_email', 'delivery@example.test')
            ->assertJsonPath('data.payment_provider', 'chapa')
            ->assertJsonPath('data.receipt_sent_at', null)
            ->assertJsonPath('data.delivery_status', StorefrontOrder::DELIVERY_DELIVERED)
            ->assertJsonCount(1, 'data.downloads');
        $order = StorefrontOrder::query()->where('uuid', $uuid)->firstOrFail();
        $this->assertSame(StorefrontPaymentAttempt::STATUS_SUCCESSFUL, $order->paymentAttempts()->sole()->status);
        $this->assertNotNull($order->delivered_at);
        $this->assertCount(1, $order->entitlements);
        $this->assertStringContainsString('/storefront/downloads/', $status->json('data.downloads.0.url'));
        Queue::assertPushed(SendStorefrontReceipt::class, 1);
        $order->update(['receipt_sent_at' => now()]);
        $this->getJson($base.'/orders/'.$uuid.'?tx_ref='.$reference)->assertOk()
            ->assertJsonPath('data.receipt_sent_at', $order->receipt_sent_at->toIso8601String());
        Http::assertSentCount(2);
    }

    public function testRejectedCancellationKeepsPendingOrderAndDoesNotExposeDownloads(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        $this->mockPlatformChapaClient('https://checkout.chapa.co/checkout/payment/retry', 'retry');
        Http::preventStrayRequests();
        Http::fake([
            'https://api.chapa.co/v1/transaction/verify/*' => Http::response(['status' => 'failed', 'message' => 'Payment not paid yet'], 404),
            'https://api.chapa.co/v1/transaction/cancel/*' => Http::response(['status' => 'failed'], 422),
        ]);
        [$store, $product] = $this->createStoreProduct();
        $base = "/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}";
        $uuid = $this->postJson($base.'/checkout', [
            'buyer_name' => 'Sara Buyer',
            'buyer_email' => 'pending@example.test',
        ])->assertOk()->json('order_id');
        $order = StorefrontOrder::query()->where('uuid', $uuid)->firstOrFail();

        $this->postJson(route('storefront.order.cancel', ['order' => $uuid]), [
            'tx_ref' => $order->chapa_tx_ref,
        ])->assertConflict();

        $this->assertSame(StorefrontOrder::STATUS_PENDING, $order->fresh()->status);
        $this->assertSame(StorefrontPaymentAttempt::STATUS_PENDING, $order->paymentAttempts()->sole()->status);
        $this->assertCount(0, $order->entitlements);
        Http::assertSentCount(4);
    }

    public function testPaymentCompletedDuringCancellationGrantsCourseAccess(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        Queue::fake([SendStorefrontReceipt::class]);
        [$store, $product] = $this->createStoreProduct();
        $product->update(['type' => 'course']);
        $product->files()->detach();
        $course = $product->course()->create(['published_at' => now()]);
        $this->mockPlatformChapaClient('https://checkout.chapa.co/checkout/payment/course', 'course');
        Http::preventStrayRequests();
        $base = "/api/v1/public/biolinks/{$store->id}/digital-products/{$product->id}";
        $email = 'course-buyer@example.test';
        $uuid = $this->postJson($base.'/checkout', [
            'buyer_name' => 'Sara Buyer',
            'buyer_email' => $email,
        ])->assertOk()->json('order_id');
        $order = StorefrontOrder::query()->where('uuid', $uuid)->firstOrFail();
        $reference = $order->chapa_tx_ref;
        Http::fake([
            'https://api.chapa.co/v1/transaction/verify/'.$reference => Http::sequence()
                ->push(['status' => 'failed', 'message' => 'Payment not paid yet'], 404)
                ->push(['status' => 'success', 'data' => [
                    'status' => 'success', 'tx_ref' => $reference, 'amount' => '56.00', 'currency' => 'ETB',
                ]]),
            'https://api.chapa.co/v1/transaction/cancel/'.$reference => Http::response(['status' => 'failed'], 422),
        ]);

        $this->postJson(route('storefront.order.cancel', ['order' => $uuid]), ['tx_ref' => $reference])
            ->assertOk()
            ->assertJsonPath('data.status', StorefrontOrder::STATUS_COMPLETED)
            ->assertJsonPath('data.delivery_status', StorefrontOrder::DELIVERY_DELIVERED)
            ->assertJsonPath('data.downloads', []);

        $enrollment = $course->enrollments()->sole();
        $this->assertSame($order->id, $enrollment->storefront_order_id);
        $this->assertSame(hash('sha256', $email), $enrollment->portal_email_hash);
        $this->assertSame('active', $enrollment->status);
        Queue::assertPushed(SendStorefrontReceipt::class, 1);
    }

    /** @return array{Store, DigitalProduct} */
    private function createStoreProduct(): array
    {
        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $store = Store::factory()->create(['workspace_id' => $workspace->id, 'user_id' => $creator->id]);
        $product = $this->createApprovedProduct($creator, $workspace, 5600);
        $product->biolinks()->attach($store->id);

        return [$store, $product];
    }

    private function createApprovedProduct(User $creator, $workspace, int $priceCents): DigitalProduct
    {
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Test Marketplace Product '.Str::random(6),
            'price_cents' => $priceCents,
            'currency' => 'ETB',
            'status' => 'approved',
            'approved_at' => now(),
            'type' => 'digital',
        ]);

        $file = FileEntry::query()->create([
            'name' => 'product.pdf',
            'file_name' => 'product-'.Str::uuid().'.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'type' => 'file',
            'file_size' => 200,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
        $product->files()->attach($file->id);

        return $product;
    }

    private function mockPlatformChapaClient(string $checkoutUrl, string $reference): void
    {
        Http::fake([
            'https://api.chapa.co/v1/transaction/initialize' => Http::response([
                'status' => 'success',
                'data' => ['checkout_url' => $checkoutUrl],
            ]),
        ]);
    }
}
