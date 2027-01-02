<?php

namespace Tests\Feature;

use App\Payments\Chapa\LinketChapaManager;
use App\Storefront\DigitalProductMutationService;
use App\Storefront\Jobs\DeliverStorefrontOrder;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Services\ChapaStorefrontCheckout;
use App\Storefront\Services\DirectStorefrontCheckout;
use App\Storefront\StorefrontCheckout;
use App\Storefront\StorefrontWebhookHandler;
use App\TelegramAccess\Models\TelegramAccessGrant;
use DomainException;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\Feature\Concerns\BuildsTelegramCommerceFixtures;
use Tests\TestCase;

class TelegramAccessCommerceGuardsTest extends TestCase
{
    use BuildsTelegramCommerceFixtures;
    use DatabaseTransactions;

    public function testDefaultGateHidesAndBlocksCheckoutEvenWithAnAttachedFile(): void
    {
        [$product] = $this->telegramOffer();
        $this->addUnrelatedFile($product);
        $this->assertFalse(config('telegram-access.commerce_enabled'));
        $this->assertFalse(DigitalProduct::query()->publiclyListed()->whereKey($product->id)->exists());
        Http::preventStrayRequests();
        $this->expectException(HttpException::class);
        app(StorefrontCheckout::class)->create($product);
    }

    public function testDirectPlatformCheckoutCannotBypassDisabledGate(): void
    {
        [$product] = $this->telegramOffer();
        $this->expectException(HttpException::class);
        app(ChapaStorefrontCheckout::class)->createPlatformOrder($product, null, [], $product->creator);
    }

    public function testFreeCheckoutCannotCreateTelegramAccess(): void
    {
        [$product] = $this->telegramOffer();
        config()->set('telegram-access.commerce_enabled', true);
        $product->update(['price_cents' => 0]);
        $this->expectException(HttpException::class);
        app(StorefrontCheckout::class)->create($product);
    }

    public function testDirectCheckoutCannotSellTelegramAccess(): void
    {
        [$product] = $this->telegramOffer();
        config()->set('telegram-access.commerce_enabled', true);
        $this->expectException(HttpException::class);
        app(DirectStorefrontCheckout::class)->create($product, null, []);
    }

    public function testDisconnectedChatRollsBackPendingOrderBeforeProviderInitialization(): void
    {
        [$product, $buyer, $chatId] = $this->telegramOffer();
        config()->set('telegram-access.commerce_enabled', true);
        DB::table('telegram_access_chats')->where('id', $chatId)->update(['disconnected_at' => now()]);
        Http::fake();
        $manager = $this->mock(LinketChapaManager::class);
        $manager->shouldReceive('isEnabled')->andReturn(true);
        $manager->shouldReceive('platformSecret')->never();

        try {
            app(StorefrontCheckout::class)->create($product, null, ['email' => $buyer->email]);
            $this->fail('A disconnected private chat cannot sell access.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('product', $exception->errors());
        }
        Http::assertNothingSent();
        $this->assertFalse($product->orders()->exists());
    }

    public function testLegacyCallbackCannotMarkTelegramOrderPaid(): void
    {
        [$product, $buyer] = $this->telegramOffer();
        $order = $this->syntheticPlatformOrder($product, $buyer);
        $this->expectException(DomainException::class);
        try {
            app(StorefrontWebhookHandler::class)->fulfill($order, $buyer->email, ['payment_gateway' => 'chapa']);
        } finally {
            $this->assertSame('pending_payment', $order->fresh()->status);
        }
    }

    public function testMissingSnapshotCannotMarkPaidOrderDelivered(): void
    {
        [$product, $buyer] = $this->telegramOffer();
        $this->addUnrelatedFile($product);
        $order = $this->syntheticPlatformOrder($product, $buyer);
        $order->update(['telegram_access_order' => true, 'status' => 'paid', 'paid_at' => now(), 'delivery_status' => StorefrontOrder::DELIVERY_DELIVERING]);
        (new DeliverStorefrontOrder($order->id))->handle();

        $this->assertSame('paid', $order->fresh()->status);
        $this->assertSame(StorefrontOrder::DELIVERY_FAILED, $order->fresh()->delivery_status);
        $this->assertFalse($order->entitlements()->exists());
        $this->assertFalse(TelegramAccessGrant::query()->where('storefront_order_id', $order->id)->exists());
    }

    public function testTelegramTypeCannotBeConvertedEvenWithoutPaidOrders(): void
    {
        [$product] = $this->telegramOffer();
        $this->expectException(HttpException::class);
        app(DigitalProductMutationService::class)->update($product, ['type' => 'digital'], null, $product->creator);
    }
}
