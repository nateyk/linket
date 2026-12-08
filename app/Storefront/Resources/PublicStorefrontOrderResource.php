<?php

namespace App\Storefront\Resources;

use App\Storefront\Models\StorefrontOrder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\URL;

/**
 * @mixin StorefrontOrder
 */
class PublicStorefrontOrderResource extends JsonResource
{
    public function withResponse(Request $request, JsonResponse $response): void
    {
        $response->headers->set('Cache-Control', 'private, no-store');
    }

    public function toArray(Request $request): array
    {
        $isPaid = $this->resource->isCompleted();
        $deliveryStatus = $this->delivery_status ?: ($isPaid ? 'delivered' : 'awaiting_payment');
        $hasEntitlements = $this->relationLoaded('entitlements') && $this->entitlements->isNotEmpty();
        if ($isPaid && $hasEntitlements && $deliveryStatus === StorefrontOrder::DELIVERY_AWAITING_PAYMENT) {
            $deliveryStatus = StorefrontOrder::DELIVERY_DELIVERED;
        }
        $downloadsReady = $isPaid
            && $deliveryStatus === StorefrontOrder::DELIVERY_DELIVERED
            && $hasEntitlements;

        $checkoutUrl = $this->resource->isPlatformCollected() && $this->resource->isPending()
            && $this->relationLoaded('latestPaymentAttempt')
            && $this->latestPaymentAttempt?->merchant_reference === $this->chapa_tx_ref
            && strtoupper((string) data_get($this->latestPaymentAttempt?->verification_data, 'status')) !== 'SUCCESS'
            ? $this->latestPaymentAttempt?->checkout_url
            : null;
        if (! is_string($checkoutUrl) || ! str_starts_with($checkoutUrl, 'https://')
            || filter_var($checkoutUrl, FILTER_VALIDATE_URL) === false) {
            $checkoutUrl = null;
        }

        return [
            'id' => $this->uuid,
            'uuid' => $this->uuid,
            'status' => $this->status,
            'status_label' => $this->resource->statusLabel(),
            'checkout_url' => $checkoutUrl,
            'cancel_endpoint' => $checkoutUrl === null ? null : route('storefront.order.cancel', ['order' => $this->uuid]),
            'buyer_name' => $this->buyer_name,
            'buyer_email' => $this->buyer_email,
            'product_title' => $this->whenLoaded('product', fn() => $this->product->title),
            'currency' => $this->currency,
            'gross_amount_cents' => $this->gross_amount_cents,
            'paid_at' => $this->paid_at?->toIso8601String(),
            'payment_provider' => $isPaid ? match (true) {
                $this->resource->isPlatformCollected() || (bool) $this->chapa_tx_ref => 'chapa',
                (bool) $this->stripe_checkout_session_id => 'stripe',
                default => null,
            } : null,
            'receipt_sent_at' => $isPaid ? $this->receipt_sent_at?->toIso8601String() : null,
            'delivery_status' => $deliveryStatus,
            'delivered_at' => $this->delivered_at?->toIso8601String(),
            'delivery' => [
                'status' => $deliveryStatus,
                'delivered_at' => $this->delivered_at?->toIso8601String(),
                'files_count' => $this->relationLoaded('entitlements') ? $this->entitlements->count() : 0,
            ],
            'downloads' => $downloadsReady
                ? $this->entitlements->map(fn($entitlement) => [
                    'id' => $entitlement->getKey(),
                    'name' => $entitlement->file?->getNameWithExtension() ?? 'Downloadable File',
                    'remaining_downloads' => max(0, $entitlement->download_limit - $entitlement->download_count),
                    'download_limit' => $entitlement->download_limit,
                    'download_count' => $entitlement->download_count,
                    'expires_at' => $entitlement->expires_at?->toIso8601String() ?? $entitlement->expires_at,
                    'url' => URL::temporarySignedRoute(
                        'storefront.download',
                        $entitlement->expires_at,
                        ['token' => $entitlement->token],
                    ),
                ])->values()
                : [],
        ];
    }
}
