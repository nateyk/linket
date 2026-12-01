<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Biolinks\Models\Biolink;
use App\Models\User;
use App\Payments\Chapa\ChapaV2Client;
use App\Payments\Chapa\LinketChapaManager;
use App\Stores\Models\Store;
use App\Storefront\Commission\CommissionPolicy;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\VisitorAttributes;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class ChapaStorefrontCheckout
{
    public function __construct(
        private readonly ?LinketChapaManager $chapaManager = null,
        private readonly ?StorefrontPaymentReferenceGenerator $referenceGenerator = null,
        private readonly ?CommissionPolicy $commissionPolicy = null,
    ) {
    }

    /** @param array<string, mixed> $buyer */
    public function create(DigitalProduct $product, Biolink|Store|null $store, array $buyer): StorefrontOrder
    {
        abort_unless($this->manager()->isEnabled(), 503, __('Checkout is temporarily unavailable.'));

        $creator = User::query()->findOrFail($product->user_id);

        return $this->createPlatformOrder($product, $store, $buyer, $creator);
    }

    /**
     * Platform-collected Chapa checkout: collects directly to Linket merchant.
     *
     * @param array<string, mixed> $buyer
     */
    public function createPlatformOrder(
        DigitalProduct $product,
        Biolink|Store|null $store,
        array $buyer,
        User $creator,
    ): StorefrontOrder {
        $this->validateProductAndCreator($product, $creator);

        $reference = $this->refGenerator()->generate();

        [$order, $attempt] = DB::transaction(function () use ($product, $creator, $store, $buyer, $reference): array {
            $order = $this->persistPlatformOrder($product, $creator, [
                'store' => $store,
                'buyer' => $buyer,
                'reference' => $reference,
            ]);

            $attempt = StorefrontPaymentAttempt::query()->create([
                'order_id' => $order->id,
                'merchant_reference' => $reference,
                'idempotency_key' => (string) Str::uuid(),
                'amount_cents' => (int) $product->price_cents,
                'currency' => 'ETB',
                'status' => StorefrontPaymentAttempt::STATUS_INITIALIZING,
            ]);

            return [$order, $attempt];
        }, 3);

        $session = $this->initiatePlatformSession($order, $product, $buyer, $reference, $attempt->idempotency_key);

        $attempt->update([
            'status' => StorefrontPaymentAttempt::STATUS_PENDING,
            'chapa_reference' => $session['chapa_reference'],
            'checkout_url' => $session['checkout_url'],
        ]);

        $order->setAttribute('chapaCheckoutUrl', $session['checkout_url']);

        return $order;
    }

    private function validateProductAndCreator(DigitalProduct $product, User $creator): void
    {
        abort_if($creator->isBanned(), 403, __('Temporarily unavailable.'));
        abort_unless(strtoupper((string) $product->currency) === 'ETB', 422);
        abort_unless((int) $product->price_cents >= 100, 422);
    }

    /** @param array{store: Biolink|Store|null, buyer: array<string, mixed>, reference: string} $details */
    private function persistPlatformOrder(
        DigitalProduct $product,
        User $creator,
        array $details,
    ): StorefrontOrder {
        $commission = $this->commission()->calculate($creator, (int) $product->price_cents);
        $buyer = $details['buyer'];

        $order = StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'monetization_policy' => null,
            'collection_owner' => StorefrontOrder::COLLECTION_OWNER_PLATFORM_CHAPA,
            'digital_product_id' => $product->id,
            'biolink_id' => $details['store']?->id,
            'creator_id' => $creator->id,
            'buyer_user_id' => auth()->id(),
            'buyer_name' => $buyer['name'] ?? null,
            'buyer_email' => $buyer['email'] ?? null,
            'currency' => 'ETB',
            'gross_amount_cents' => $product->price_cents,
            'commission_bps' => $commission->commissionBps,
            'commission_plan_id' => $commission->planId,
            'platform_fee_percent' => $commission->platformFeePercent,
            'platform_fee_cents' => $commission->platformFeeCents,
            'creator_earnings_cents' => $commission->creatorEarningsCents,
            'status' => 'pending_payment',
            'payment_gateway' => 'chapa',
            'chapa_tx_ref' => $details['reference'],
            'buyer_country' => VisitorAttributes::country(),
            'buyer_referrer' => VisitorAttributes::normalizedReferrer(),
        ]);

        $order->items()->create([
            'digital_product_id' => $product->id,
            'title' => $product->title,
            'unit_amount_cents' => $product->price_cents,
        ]);

        return $order;
    }

    /** @param array<string, mixed> $buyer */
    /** @param array<string, mixed> $buyer
     * @return array{checkout_url: string, chapa_reference: string|null}
     */
    private function initiatePlatformSession(
        StorefrontOrder $order,
        DigitalProduct $product,
        array $buyer,
        string $reference,
        string $idempotencyKey,
    ): array {
        $customer = $this->formatCustomer($buyer);
        $returnUrl = StorefrontChapaReturnUrls::browserSuccessUrl($order);
        $callbackUrl = url('billing/chapa/webhook');

        return app(ChapaV2Client::class)->createHostedPayment((string) $this->manager()->platformSecret(), [
            'amount_cents' => (int) $product->price_cents,
            'currency' => 'ETB',
            'merchant_reference' => $reference,
            'idempotency_key' => $idempotencyKey,
            'callback_url' => $callbackUrl,
            'return_url' => $returnUrl,
            'customer' => $customer === [] ? null : $customer,
            'customization' => [
                'title' => (string) config('app.name'),
                'description' => Str::limit((string) $product->title, 150),
            ],
        ]);
    }

    /**
     * @param array<string, mixed> $buyer
     * @return array<string, mixed>
     */
    private function formatCustomer(array $buyer): array
    {
        [$firstName, $lastName] = $this->splitBuyerName($buyer['name'] ?? null);

        return array_filter([
            'email' => $buyer['email'] ?? null,
            'phone_number' => $buyer['phone'] ?? null,
            'first_name' => $firstName,
            'last_name' => $lastName,
        ], fn (mixed $value): bool => filled($value));
    }

    /** @return array{0: string|null, 1: string|null} */
    private function splitBuyerName(?string $name): array
    {
        $parts = preg_split('/\s+/', trim((string) $name), 2) ?: [];

        return [$parts[0] ?? null, $parts[1] ?? null];
    }

    private function manager(): LinketChapaManager
    {
        return $this->chapaManager ?? app(LinketChapaManager::class);
    }

    private function refGenerator(): StorefrontPaymentReferenceGenerator
    {
        return $this->referenceGenerator ?? app(StorefrontPaymentReferenceGenerator::class);
    }

    private function commission(): CommissionPolicy
    {
        return $this->commissionPolicy ?? app(CommissionPolicy::class);
    }
}
