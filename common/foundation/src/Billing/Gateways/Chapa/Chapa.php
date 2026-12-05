<?php

namespace Common\Billing\Gateways\Chapa;

use App\Payments\ChapaGateway;
use App\Payments\Chapa\ProCheckoutPrices;
use App\Payments\Models\PaymentTransaction;
use Illuminate\Support\Facades\Cache;
use Common\Billing\Gateways\Contracts\CommonSubscriptionGatewayActions;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;

class Chapa implements CommonSubscriptionGatewayActions
{
    public function isEnabled(): bool
    {
        return app(ChapaGateway::class)->isEnabled();
    }

    public function syncPlan(Product $product): bool
    {
        return true;
    }

    public function deletePlan(Product $product): bool
    {
        return true;
    }

    public function changePlan(Subscription $subscription, Product $newProduct, Price $newPrice): bool
    {
        abort_unless($newProduct->active && !$newProduct->free && $newPrice->product_id == $newProduct->id
            && strtoupper((string) $newPrice->currency) === 'ETB', 422, __('This plan price is not supported.'));
        ProCheckoutPrices::assertCurrent($newProduct, $newPrice);

        $changed = Cache::lock('chapa-subscription-checkout:'.$subscription->user_id, 120)->get(function () use ($subscription, $newProduct, $newPrice): bool {
            abort_if(PaymentTransaction::query()->where('payable_type', Subscription::class)
                ->where('payable_id', $subscription->id)->where('status', 'pending')->exists(),
                409, __('A subscription payment is already pending. Check Billing before changing plans.'));

            $subscription->update([
                'pending_product_id' => $newProduct->id,
                'pending_price_id' => $newPrice->id,
            ]);

            return true;
        });
        abort_if($changed === false, 409, __('A subscription payment is already being prepared.'));

        return true;
    }

    public function cancelSubscription(Subscription $subscription, bool $atPeriodEnd = true): bool
    {
        return true;
    }

    public function resumeSubscription(Subscription $subscription, array $gatewayParams = []): bool
    {
        return true;
    }

    public function isSubscriptionIncomplete(Subscription $subscription): bool
    {
        return $subscription->gateway_status === 'pending';
    }

    public function isSubscriptionPastDue(Subscription $subscription): bool
    {
        return $subscription->gateway_status === 'past_due';
    }
}
