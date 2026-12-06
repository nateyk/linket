<?php

namespace Common\Billing\Gateways\Chapa;

use App\Payments\ChapaGateway;
use App\Payments\Chapa\ProCheckoutPrices;
use App\Payments\Chapa\SubscriptionCheckoutRecovery;
use Illuminate\Support\Facades\Cache;
use App\Payments\Models\PaymentTransaction;
use Common\API\ExcludeRoutesFromPublicDocs;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

#[ExcludeRoutesFromPublicDocs]
class ChapaController extends Controller
{
    public function __construct()
    {
        $this->middleware('auth');
    }

    /**
     * @operationId createChapaSubscriptionCheckout
     */
    public function checkout(Request $request)
    {
        $data = $request->validate([
            'product_id' => 'required|integer|exists:products,id',
            'price_id' => 'required|integer|exists:prices,id',
        ]);
        $product = Product::findOrFail($data['product_id']);
        abort_unless($product->active, 422, __('This plan is not accepting new subscriptions.'));
        abort_unless(app(ChapaGateway::class)->isEnabled(), 503, __('Chapa payments are not configured.'));
        $price = Price::query()
            ->where('id', $data['price_id'])
            ->where('product_id', $product->id)
            ->firstOrFail();
        abort_if($product->free, 422, 'Free plans do not require checkout.');
        abort_unless(strtolower((string) $price->currency) === 'etb', 422, 'Set an ETB price before accepting Chapa payments.');

        $result = Cache::lock('chapa-subscription-checkout:'.$request->user()->id, 120)
            ->get(fn () => $this->startCheckout($request, Product::findOrFail($product->id), $price));
        abort_if($result === false, 409, __('A subscription payment is already being prepared.'));

        return $result;
    }

    private function startCheckout(Request $request, Product $product, Price $price)
    {
        $price = $price->fresh();
        abort_unless($price && $product->active && !$product->free && $price->product_id == $product->id
            && strtoupper((string) $price->currency) === 'ETB' && $price->amount > 0,
            409, __('The plan price has changed. Refresh and try again.'));
        ProCheckoutPrices::assertCurrent($product, $price);

        $ownedSubscriptions = Subscription::query()->where('user_id', $request->user()->id)
            ->where('gateway_name', 'chapa')->select('id');
        $pending = PaymentTransaction::query()->where('payable_type', Subscription::class)
            ->whereIn('payable_id', $ownedSubscriptions)->where('status', 'pending')->latest('id')->first();
        if ($pending) {
            $recovery = app(SubscriptionCheckoutRecovery::class);
            $state = $recovery->refresh($pending);
            abort_if($state === 'paid', 409, __('Your previous payment was confirmed. Check Billing before paying again.'));
            if ($state !== 'closed') {
                $samePrice = (int) ($pending->verification_data['price_id'] ?? 0) === $price->id;
                if ($samePrice && filled($pending->checkout_url) && $state === 'unpaid') {
                    return response()->json(['checkout_url' => $pending->checkout_url, 'tx_ref' => $pending->tx_ref]);
                }
                if (in_array($state, ['unpaid', 'retryable'], true)) {
                    $state = $recovery->cancelUnpaid($pending);
                }
                abort_if($state === 'paid', 409, __('Your previous payment was confirmed. Check Billing before paying again.'));
                abort_unless($state === 'closed', 409, __('Your previous payment could not be safely closed. Check Billing or try again.'));
            }
            abort_if(PaymentTransaction::query()->where('payable_type', Subscription::class)
                ->whereIn('payable_id', $ownedSubscriptions)->where('status', 'pending')->exists(),
                409, __('Another subscription payment is still pending. Check Billing before paying again.'));
        }

        $subscription = Subscription::query()
            ->where('user_id', $request->user()->id)
            ->where('gateway_name', 'chapa')
            ->whereNull('ends_at')
            ->latest('id')
            ->first();

        if (!$subscription) {
            $subscription = Subscription::create([
                'user_id' => $request->user()->id,
                'product_id' => $product->id,
                'price_id' => $price->id,
                'gateway_name' => 'chapa',
                'gateway_status' => 'pending',
            ]);
        } elseif ($subscription->product_id !== $product->id || $subscription->price_id !== $price->id) {
            $subscription->update([
                'pending_product_id' => $product->id,
                'pending_price_id' => $price->id,
                'gateway_status' => 'pending',
            ]);
        } elseif ($subscription->pending_price_id || $subscription->pending_product_id) {
            $subscription->update(['pending_product_id' => null, 'pending_price_id' => null]);
        }

        $effectivePrice = $price;
        $transaction = app(ChapaGateway::class)->createTransaction(
            $subscription,
            $subscription->renews_at ? 'subscription_renewal' : 'subscription_initial',
            number_format((float) $effectivePrice->amount, 2, '.', ''),
            url("checkout/{$product->id}/{$effectivePrice->id}/chapa/return?tx_ref={tx_ref}"),
            "{$product->name} subscription",
            snapshot: ['product_id' => $product->id, 'price_id' => $effectivePrice->id],
        );

        return response()->json([
            'checkout_url' => $transaction->checkout_url,
            'tx_ref' => $transaction->tx_ref,
        ]);
    }

    /**
     * @operationId getChapaPaymentStatus
     */
    public function status(Request $request, string $txRef)
    {
        $transaction = PaymentTransaction::query()
            ->where('tx_ref', $txRef)
            ->where('payable_type', Subscription::class)
            ->with('payable')
            ->firstOrFail();
        abort_unless($transaction->payable?->user_id === $request->user()->id, 403);

        if ($transaction->status === 'pending' && Cache::add('chapa:subscription-status:'.$transaction->id, true, 10)) {
            app(SubscriptionCheckoutRecovery::class)->refresh($transaction);
            $transaction->refresh();
        }

        return response()->json([
            'status' => $transaction->status,
            'subscription_id' => $transaction->payable_id,
        ]);
    }
}
