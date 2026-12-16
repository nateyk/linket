<?php

declare(strict_types=1);

namespace App\Payments\Controllers;

use App\Payments\Documents\BillingDocument;
use App\Payments\Models\PaymentTransaction;
use App\Payments\Chapa\ProCheckoutPrices;
use App\Storefront\Support\EtbMajorAmount;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Routing\Controller;
use RuntimeException;

/**
 * Read-only Pro billing summary backed solely by Chapa payment transactions.
 * No bank reference submissions, manual verification or legacy provider state.
 */
final class ChapaBillingHistoryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $plan = Product::query()->where('system_key', 'pro')->where('active', true)->first();
        $monthly = $plan ? ProCheckoutPrices::monthly($plan) : null;

        $subscriptionQuery = Subscription::query()
            ->where('user_id', $user->id)
            ->where('gateway_name', 'chapa')
            ->where('product_id', $plan?->id);
        $subscription = (clone $subscriptionQuery)->latest('id')->first();
        $ownedIds = (clone $subscriptionQuery)->pluck('id');
        $selectedPrice = $subscription?->pending_price_id
            ? Price::query()->where('product_id', $plan?->id)->find($subscription->pending_price_id)
            : $subscription?->price;
        $annual = $selectedPrice && ProCheckoutPrices::isAnnual($selectedPrice);
        $price = $annual && $plan ? ProCheckoutPrices::annual($plan) : $monthly;

        $transactions = PaymentTransaction::query()
            ->where('gateway', 'chapa')
            ->where('payable_type', Subscription::class)
            ->whereIn('payable_id', $ownedIds)
            ->whereIn('purpose', ['subscription_initial', 'subscription_renewal'])
            ->latest('id')->limit(50)->get();

        $payments = $transactions->map(static function (PaymentTransaction $transaction): array {
            $cents = EtbMajorAmount::cents((string) $transaction->amount);
            if ($cents === null) {
                throw new RuntimeException('Invalid subscription payment amount in Chapa ledger.');
            }

            return [
                'payment_id' => $transaction->uuid,
                'amount_cents' => $cents,
                'currency' => $transaction->currency,
                'status' => match ($transaction->status) {
                    'paid' => 'paid',
                    'failed' => 'failed',
                    default => 'pending_payment',
                },
                'transaction_reference' => $transaction->tx_ref,
                'provider' => 'chapa',
                'paid_at' => $transaction->verified_at?->toIso8601String(),
                'created_at' => $transaction->created_at?->toIso8601String(),
                'receipt_url' => $transaction->status === 'paid'
                    ? route('billing.chapa.receipt', ['payment' => $transaction->uuid], absolute: false)
                    : null,
            ];
        })->values();

        $pending = $payments->first(static fn (array $payment): bool => $payment['status'] === 'pending_payment');

        return response()->json([
            'subscription_gateway' => 'chapa',
            'pro_plan' => [
                'monthly_price_cents' => $monthly ? EtbMajorAmount::cents((string) $monthly->getRawOriginal('amount')) : null,
                'renewal_price_cents' => $price ? EtbMajorAmount::cents((string) $price->getRawOriginal('amount')) : null,
                'billing_period' => $annual ? 'year' : 'month',
                'currency' => 'ETB',
                'product_id' => $plan?->id,
                'price_id' => $price?->id,
            ],
            'pro_subscription' => [
                'status' => $subscription?->gateway_status ?? 'inactive',
                'renews_at' => $subscription?->renews_at?->toIso8601String(),
                'ends_at' => $subscription?->ends_at?->toIso8601String(),
                'can_renew' => $price !== null && (!$subscription || $subscription->ends_at !== null
                    || !($subscription->renews_at?->isFuture() ?? false)),
                'payments' => $payments,
                'pending_payment' => $pending ? [
                    'payment_id' => $pending['payment_id'],
                    'status' => $pending['status'],
                    'amount_cents' => $pending['amount_cents'],
                ] : null,
            ],
        ])->header('Cache-Control', 'no-store, private');
    }
    public function receipt(Request $request, string $payment): Response
    {
        $buyer = $request->user();

        $transaction = PaymentTransaction::query()
            ->where('uuid', $payment)
            ->where('gateway', 'chapa')
            ->where('status', 'paid')
            ->whereIn('purpose', ['subscription_initial', 'subscription_renewal'])
            ->where('payable_type', Subscription::class)
            ->whereIn('payable_id', Subscription::query()
                ->select('id')
                ->where('user_id', $buyer->id)
                ->where('gateway_name', 'chapa')
                ->whereHas('product', fn ($product) => $product->where('system_key', 'pro')))
            ->firstOrFail();

        $amount = EtbMajorAmount::cents((string) $transaction->amount);
        if ($amount === null) {
            throw new RuntimeException('Invalid subscription payment amount in Chapa ledger.');
        }

        return BillingDocument::pdf([
            'title' => __('Pro subscription receipt'),
            'reference' => $transaction->uuid,
            'date' => $transaction->verified_at?->timezone('Africa/Addis_Ababa')->format('Y-m-d H:i T'),
            'buyerName' => $buyer->name,
            'buyerEmail' => $buyer->email,
            'sellerName' => 'Linket',
            'paymentReference' => $transaction->tx_ref,
            'paymentMethod' => 'Chapa',
            'items' => [['description' => __('Linket Pro subscription'), 'quantity' => 1, 'unitAmount' => $amount]],
            'total' => $amount,
            'totalLabel' => __('Amount paid'),
            'currency' => strtoupper($transaction->currency),
            'note' => __('This receipt confirms the subscription payment. It is not a tax invoice.'),
        ], "linket-pro-{$transaction->uuid}.pdf");
    }

}
