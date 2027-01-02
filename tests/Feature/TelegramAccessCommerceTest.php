<?php

namespace Tests\Feature;

use App\Payments\Chapa\ChapaProfileMode;
use App\Payments\Chapa\LinketChapaManager;
use App\Storefront\Commission\CommissionPolicy;
use App\Storefront\DigitalProductRefundService;
use App\Storefront\Jobs\DeliverStorefrontOrder;
use App\Storefront\Jobs\SendStorefrontReceipt;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Services\PlatformOrderRefundRequest;
use App\Storefront\Services\StorefrontPaymentVerificationService;
use App\Storefront\StorefrontCheckout;
use App\Storefront\StorefrontWebhookHandler;
use App\TelegramAccess\Models\TelegramAccessGrant;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Notification;
use Tests\Feature\Concerns\BuildsTelegramCommerceFixtures;
use Tests\TestCase;

class TelegramAccessCommerceTest extends TestCase
{
    use BuildsTelegramCommerceFixtures;
    use DatabaseTransactions;

    public function testVerifiedChapaCheckoutCapturesGrantBeforeProviderAndDeliversOnlyPaidAccess(): void
    {
        [$product, $buyer, $chatId] = $this->telegramOffer();
        $this->addUnrelatedFile($product);
        $this->actingAs($buyer);
        $this->prepareSyntheticGateway();
        $this->fakeCheckoutAndVerification($product->id);

        $order = app(StorefrontCheckout::class)->create($product, null, ['email' => $buyer->email, 'name' => $buyer->name]);
        $grant = TelegramAccessGrant::query()->where('storefront_order_id', $order->id)->sole();
        $this->assertTrue($order->telegram_access_order);
        $this->assertNull($grant->starts_at);
        $this->assertSame(30, $grant->duration_days);
        $this->assertSame(1500, $order->platform_fee_cents);
        $reference = $order->chapa_tx_ref;

        // Disabling new sales must never strand a verified pending checkout.
        config()->set('telegram-access.commerce_enabled', false);
        $verification = app(StorefrontPaymentVerificationService::class);
        $verification->verifyAndFulfill($reference);
        $verification->verifyAndFulfill($reference);
        Http::assertSentCount(2);
        $this->assertSame('paid', $order->fresh()->status);
        $this->assertSame(StorefrontOrder::DELIVERY_DELIVERING, $order->fresh()->delivery_status);
        Bus::assertDispatchedTimes(DeliverStorefrontOrder::class, 1);
        $this->assertNull($grant->refresh()->starts_at);

        (new DeliverStorefrontOrder($order->id))->handle();
        (new DeliverStorefrontOrder($order->id))->handle();
        $this->assertSame(StorefrontOrder::DELIVERY_DELIVERED, $order->fresh()->delivery_status);
        $this->assertNotNull($grant->refresh()->starts_at);
        $this->assertSame($chatId, $grant->telegram_access_chat_id);
        $this->assertSame(1, TelegramAccessGrant::query()->where('storefront_order_id', $order->id)->count());
        $this->assertFalse($order->entitlements()->exists());

        $refunds = app(DigitalProductRefundService::class);
        $refunds->refundPlatformOrder(PlatformOrderRefundRequest::forOrder($order, 10000, 'Synthetic partial', $product->user_id)
            ->withExternalReference('telegram-test-partial-' . $order->id)->withoutProviderCall());
        $this->assertNull($grant->refresh()->revoked_at);
        $refunds->refundPlatformOrder(PlatformOrderRefundRequest::forOrder($order, 20000, 'Synthetic full', $product->user_id)
            ->withExternalReference('telegram-test-full-' . $order->id)->withoutProviderCall());
        $this->assertSame('refunded', $order->fresh()->status);
        app(StorefrontWebhookHandler::class)->fulfill($order, $buyer->email, ['payment_gateway' => 'chapa'], ChapaProfileMode::Test);
        $this->assertSame('refunded', $order->fresh()->status);
        $this->assertNotNull($grant->refresh()->revoked_at);
        $this->assertFalse(TelegramAccessGrant::query()->activeForBuyerInChat($buyer->id, $chatId, now())->exists());
        (new DeliverStorefrontOrder($order->id))->handle();
        $this->assertNotNull($grant->refresh()->revoked_at);
        Http::assertSentCount(2);
    }

    public function testExistingFileOrdersStillUseNormalDeliveryWithoutTelegramGrant(): void
    {
        [$telegramOffer, $buyer] = $this->telegramOffer();
        $product = DigitalProduct::query()->create([
            'workspace_id' => $telegramOffer->workspace_id,
            'user_id' => $telegramOffer->user_id,
            'title' => 'Ordinary digital file',
            'price_cents' => 30000,
            'currency' => 'ETB',
            'status' => 'approved',
            'type' => 'digital',
        ]);
        $this->addUnrelatedFile($product);
        $order = $this->syntheticPlatformOrder($product, $buyer);
        $order->update(['status' => 'paid', 'paid_at' => now(), 'delivery_status' => StorefrontOrder::DELIVERY_DELIVERING]);
        Bus::fake([SendStorefrontReceipt::class]);

        (new DeliverStorefrontOrder($order->id))->handle();
        (new DeliverStorefrontOrder($order->id))->handle();
        $this->assertSame(StorefrontOrder::DELIVERY_DELIVERED, $order->fresh()->delivery_status);
        $this->assertSame(1, $order->entitlements()->count());
        $this->assertFalse(TelegramAccessGrant::query()->where('storefront_order_id', $order->id)->exists());
    }

    private function prepareSyntheticGateway(): void
    {
        config()->set('telegram-access.commerce_enabled', true);
        $this->mock(\App\TelegramAccess\Bot\TelegramChatHealth::class)->shouldReceive('verify')->once();
        Notification::fake();
        Bus::fake([SendStorefrontReceipt::class, DeliverStorefrontOrder::class]);
        Http::preventStrayRequests();
        $manager = $this->mock(LinketChapaManager::class);
        $manager->shouldReceive('isEnabled')->andReturn(true);
        $manager->shouldReceive('platformSecret')->andReturn('CHASECK_TEST-fixture');
        $this->app->instance(CommissionPolicy::class, new CommissionPolicy(
            bpsResolver: fn (): int => 500,
            planResolver: fn () => null,
        ));
    }

    private function fakeCheckoutAndVerification(int $productId): void
    {
        Http::fake([
            'https://api.chapa.co/v1/transaction/initialize' => function (Request $request) use ($productId) {
                $order = StorefrontOrder::query()->where('digital_product_id', $productId)->sole();
                $grant = TelegramAccessGrant::query()->where('storefront_order_id', $order->id)->sole();
                $this->assertTrue($order->telegram_access_order);
                $this->assertNull($grant->starts_at);
                $this->assertSame('pending_payment', $order->status);
                $this->assertSame($order->chapa_tx_ref, $request['tx_ref']);
                $this->assertSame(StorefrontPaymentAttempt::STATUS_INITIALIZING, $order->latestPaymentAttempt()->firstOrFail()->status);

                return Http::response(['status' => 'success', 'data' => ['checkout_url' => 'https://checkout.chapa.co/checkout/payment/synthetic']]);
            },
            'https://api.chapa.co/v1/transaction/verify/*' => function (Request $request) {
                return Http::response(['status' => 'success', 'data' => [
                    'status' => 'success',
                    'tx_ref' => basename($request->url()),
                    'amount' => '300.00',
                    'currency' => 'ETB',
                    'reference' => 'synthetic',
                ]]);
            },
        ]);
    }
}
