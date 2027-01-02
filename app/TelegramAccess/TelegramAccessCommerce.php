<?php

namespace App\TelegramAccess;

use App\Payments\Chapa\ChapaProfileMode;
use App\Storefront\Jobs\DeliverStorefrontOrder;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use DomainException;
use Illuminate\Validation\ValidationException;

/** New checkout admission is independent of lifetime entitlement cleanup. */
final class TelegramAccessCommerce
{
    public function assertCheckoutAllowed(DigitalProduct $product): void
    {
        if (!$product->isTelegramAccess()) {
            return;
        }

        abort_unless(config('telegram-access.commerce_enabled'), 404);
        abort_unless($product->price_cents >= 100, 422, __('Telegram access requires a paid purchase.'));
        if (config('telegram-access.qa_only')) {
            app(TelegramAccessQaGate::class)->assertTestMerchant();
        }
    }

    public function capturePurchase(DigitalProduct $product, StorefrontOrder $order): void
    {
        if (!$product->isTelegramAccess()) {
            return;
        }

        $this->assertCheckoutAllowed($product);
        $this->assertPlatformOrder($order);

        try {
            app(TelegramAccessGrantService::class)->snapshotForOrder($order->id);
            $order->update(['telegram_access_order' => true]);
        } catch (DomainException) {
            throw ValidationException::withMessages([
                'product' => __('This Telegram access offer is temporarily unavailable.'),
            ]);
        }
    }

    public function handlesOrder(StorefrontOrder $order): bool
    {
        // Persisted with the snapshot before settlement. Existing orders do not
        // query Telegram tables or depend on the new feature being enabled.
        return (bool) ($order->getAttributes()['telegram_access_order'] ?? false)
            || $order->product?->isTelegramAccess() === true;
    }

    public function assertPlatformOrder(StorefrontOrder $order): void
    {
        throw_unless($order->isPlatformCollected(), DomainException::class, 'Telegram access requires platform checkout.');
        throw_unless($order->payment_gateway === 'chapa', DomainException::class, 'Telegram access requires Chapa payment.');
    }

    public function assertVerifiedSettlement(
        StorefrontOrder $order,
        array $gatewayAttributes,
        ?ChapaProfileMode $mode,
    ): void {
        $this->assertPlatformOrder($order);
        throw_unless(($gatewayAttributes['payment_gateway'] ?? null) === 'chapa', DomainException::class, 'Telegram access requires verified Chapa settlement.');
        throw_unless($mode !== null, DomainException::class, 'Telegram access requires a verified platform merchant profile.');
        throw_if(config('telegram-access.qa_only') && $mode !== ChapaProfileMode::Test, DomainException::class, 'Telegram QA accepts only TEST settlement.');
    }

    public function queueDelivery(StorefrontOrder $order): void
    {
        $order->update([
            'delivery_status' => StorefrontOrder::DELIVERY_DELIVERING,
            'delivery_error' => null,
        ]);
        DeliverStorefrontOrder::dispatch($order->id)->afterCommit();
    }

    public function activatePurchase(StorefrontOrder $order): void
    {
        $this->assertPlatformOrder($order);
        $grant = app(TelegramAccessGrantService::class)->activateForOrder($order->id);
        throw_unless($grant->starts_at !== null, DomainException::class, 'Telegram access payment grant could not be activated.');
        throw_unless($grant->revoked_at === null, DomainException::class, 'Telegram access payment grant was revoked.');
    }

    // Called exclusively once the existing completed-refund calculation has
    // confirmed a full refund. Do not gate revocation on new checkout settings.
    public function revokeFullRefund(StorefrontOrder $order): void
    {
        if (!$this->handlesOrder($order)) {
            return;
        }

        $order->update(['status' => 'refunded']);
        app(TelegramAccessGrantService::class)->revokeRefundedOrder($order->id);
    }

    public function assertTypeUnchanged(DigitalProduct $product, string $target): void
    {
        if ($target === ($product->type ?? 'digital')) {
            return;
        }

        abort_if(
            $product->isTelegramAccess() || $target === TelegramAccessGrantService::PRODUCT_TYPE,
            422,
            __('Telegram access item types cannot be converted. Create a new item instead.'),
        );
    }
}
