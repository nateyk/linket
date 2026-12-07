<?php

namespace App\Payments;

use App\Notifications\AdminInbox;
use App\Notifications\NotificationEventType;
use App\Payments\Models\ChapaSubscriptionNotice;
use App\Payments\Models\PaymentTransaction;
use App\Payments\Notifications\ChapaProActivatedNotification;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use App\Storefront\Services\StorefrontPaymentVerificationService;
use App\Storefront\StorefrontWebhookHandler;
use App\Storefront\Support\EtbMajorAmount;
use Carbon\Carbon;
use Common\Billing\Invoices\Invoice;
use Common\Billing\Models\Price;
use Common\Billing\Subscription;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use RuntimeException;

class ChapaPaymentFulfillment
{
    /**
     * When buyers return from Chapa before the webhook arrives (common on
     * local DDEV), verify the tx_ref against Chapa and fulfill if paid.
     */
    public function syncPendingStorefrontOrder(StorefrontOrder $order): void
    {
        if ($order->status === 'paid' || blank($order->chapa_tx_ref)) {
            return;
        }
        if ($order->isPlatformCollected()) {
            $this->syncPlatformOrder($order);
            return;
        }
        if ($order->payment_gateway !== 'chapa') {
            return;
        }

        $transaction = PaymentTransaction::query()
            ->where('tx_ref', $order->chapa_tx_ref)
            ->where('payable_type', StorefrontOrder::class)
            ->where('payable_id', $order->id)
            ->where('status', '!=', 'paid')
            ->first();

        if (!$transaction) {
            return;
        }

        try {
            $this->fulfill(
                $transaction,
                app(ChapaGateway::class)->verify($transaction),
            );
        } catch (PaymentVerificationException $e) {
            $this->recordVerificationFailure($transaction, $e);
        } catch (\Throwable) {
            // Still pending — success page will poll again.
        }
    }

    private function syncPlatformOrder(StorefrontOrder $order): void
    {
        if (! $order->isPending() && ! $order->isVerifying()) {
            return;
        }
        $attempt = StorefrontPaymentAttempt::query()
            ->where('order_id', $order->id)
            ->where('merchant_reference', $order->chapa_tx_ref)
            ->first();
        if (!$attempt || !Cache::add('marketplace:buyer-verification:'.$attempt->id, true, 10)) {
            return;
        }

        try {
            app(StorefrontPaymentVerificationService::class)->verifyAndFulfill($attempt->merchant_reference);
        } catch (\Throwable) {
            // Only verified provider evidence can release the purchased files.
            // A temporarily unavailable or mismatched response remains unpaid.
        }
    }

    public function fulfill(PaymentTransaction $transaction, array $verification): void
    {
        DB::transaction(function () use ($transaction, $verification): void {
            $transaction = PaymentTransaction::query()
                ->with('payable')
                ->lockForUpdate()
                ->findOrFail($transaction->id);

            if ($transaction->status === 'paid') return;

            $data = app(ChapaGateway::class)->verifiedData($verification);
            $verifiedCents = EtbMajorAmount::cents(Arr::get($data, 'amount'));
            $expectedCents = EtbMajorAmount::cents($transaction->amount);
            $currency = strtoupper((string) Arr::get($data, 'currency'));
            if (!app(ChapaGateway::class)->isSuccessful($data)) {
                $status = strtolower((string) Arr::get($data, 'status'));
                throw new PaymentVerificationException(
                    'payment_not_successful',
                    in_array($status, ['failed', 'cancelled'], true),
                );
            }
            $verifiedReference = Arr::get($data, 'tx_ref');
            if (
                filled($verifiedReference) &&
                !hash_equals($transaction->tx_ref, (string) $verifiedReference)
            ) {
                throw new PaymentVerificationException('transaction_reference_mismatch', true);
            }
            if ($verifiedCents === null || $expectedCents === null || $verifiedCents !== $expectedCents) {
                throw new PaymentVerificationException('amount_mismatch', true);
            }
            if ($currency !== $transaction->currency) {
                throw new PaymentVerificationException('currency_mismatch', true);
            }

            $transaction->update([
                'status' => 'paid',
                'buyer_email' => Arr::get($data, 'email') ?: $transaction->buyer_email,
                'buyer_name' => $transaction->buyer_name,
                'gateway_transaction_id' => (string) (Arr::get($data, 'id') ?? Arr::get($data, 'transaction_id') ?? $transaction->tx_ref),
                'verification_data' => [
                    ...Arr::only($transaction->verification_data ?? [], ['product_id', 'price_id']),
                    ...Arr::only($data, ['id', 'tx_ref', 'amount', 'currency', 'status', 'email', 'first_name', 'last_name']),
                ],
                'verified_at' => now(),
            ]);

            app(AdminInbox::class)->resolve(NotificationEventType::AdminTransactionMismatch, $transaction->id);

            match ($transaction->payable::class) {
                StorefrontOrder::class => $this->fulfillStorefrontOrder($transaction, $data),
                Subscription::class => $this->fulfillSubscription($transaction),
                default => throw new RuntimeException('Unsupported Chapa payment target.'),
            };
        });
    }

    public function recordVerificationFailure(
        PaymentTransaction $transaction,
        PaymentVerificationException $exception,
    ): void {
        if (!$exception->shouldMarkFailed) {
            return;
        }

        DB::transaction(function () use ($transaction, $exception): void {
            $locked = PaymentTransaction::query()->lockForUpdate()->findOrFail($transaction->id);
            if ($locked->status === 'paid') {
                return;
            }

            $locked->update([
                'status' => 'failed',
                'verification_data' => [
                    ...Arr::only($locked->verification_data ?? [], ['product_id', 'price_id']),
                    'failure_reason' => $exception->reason,
                ],
            ]);

            if (in_array($exception->reason, ['amount_mismatch', 'currency_mismatch', 'transaction_reference_mismatch'], true)) {
                app(AdminInbox::class)->record(NotificationEventType::AdminTransactionMismatch, $transaction->id);
            }
        }, 3);
    }

    private function fulfillStorefrontOrder(PaymentTransaction $transaction, array $data): void
    {
        /** @var StorefrontOrder $order */
        $order = $transaction->payable()->lockForUpdate()->firstOrFail();
        if (($order->payment_gateway !== null && $order->payment_gateway !== 'chapa') || $order->monetization_policy !== null) {
            throw new PaymentVerificationException('order_not_chapa', false);
        }

        app(StorefrontWebhookHandler::class)->fulfill($order, Arr::get($data, 'email'), [
            'payment_gateway' => 'chapa',
            'chapa_tx_ref' => $transaction->tx_ref,
        ]);
    }

    private function fulfillSubscription(PaymentTransaction $transaction): void
    {
        /** @var Subscription $subscription */
        $subscription = $transaction->payable()->lockForUpdate()->firstOrFail();
        $snapshot = $transaction->verification_data ?? [];
        $price = isset($snapshot['price_id'])
            ? Price::findOrFail($snapshot['price_id'])
            : ($subscription->pending_price_id
                ? Price::findOrFail($subscription->pending_price_id)
                : $subscription->price);
        $productId = $snapshot['product_id'] ?? $subscription->pending_product_id ?? $subscription->product_id;

        if (isset($snapshot['price_id']) &&
            ((int) $price->product_id !== (int) $productId
                || EtbMajorAmount::cents($price->amount) !== EtbMajorAmount::cents($transaction->amount))) {
            throw new RuntimeException('Subscription price snapshot does not match the verified payment.');
        }

        if (strtolower((string) $price->currency) !== 'etb') {
            throw new RuntimeException('Chapa subscription prices must be configured in ETB.');
        }

        $event = $subscription->gateway_name === 'chapa'
            && in_array($subscription->gateway_status, ['active', 'past_due'], true)
            && $subscription->ends_at === null
            ? 'renewed'
            : 'activated';

        $subscription->update([
            'product_id' => $productId,
            'price_id' => $price->id,
            'pending_product_id' => null,
            'pending_price_id' => null,
            'gateway_name' => 'chapa',
            'gateway_id' => $transaction->tx_ref,
            'gateway_status' => 'active',
            'ends_at' => null,
            'renews_at' => $this->nextRenewalAt($price),
        ]);

        Invoice::create([
            'uuid' => (string) Str::uuid(),
            'subscription_id' => $subscription->id,
            'status' => Invoice::STATUS_PAID,
            'amount_paid' => EtbMajorAmount::cents($transaction->amount) ?? 0,
            'currency' => 'etb',
        ]);

        $subscription->loadMissing('user', 'product');
        $notice = ChapaSubscriptionNotice::record($subscription, $event, $subscription->renews_at);
        $subscription->user?->notify(new ChapaProActivatedNotification(
            $event,
            $subscription->product?->name ?? 'Pro',
            $subscription->renews_at?->toDayDateTimeString() ?? '',
            $notice->id,
        ));
    }

    private function nextRenewalAt(Price $price): Carbon
    {
        return match (strtolower((string) $price->interval)) {
            'day', 'days' => now()->addDays(max(1, (int) $price->interval_count)),
            'week', 'weeks' => now()->addWeeks(max(1, (int) $price->interval_count)),
            'year', 'years' => now()->addYears(max(1, (int) $price->interval_count)),
            default => now()->addMonths(max(1, (int) $price->interval_count)),
        };
    }
}
