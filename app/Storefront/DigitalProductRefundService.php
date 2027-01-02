<?php

namespace App\Storefront;

use App\Models\User;
use App\Payments\Chapa\LinketChapaManager;
use App\Payments\Models\PaymentTransaction;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Ledger\RefundBreakdown;
use App\Storefront\Models\DigitalProductPaymentRefund;
use App\Storefront\Models\ProductReview;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Notifications\CreatorFinanceNotifications;
use App\Storefront\Services\PlatformOrderRefundRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class DigitalProductRefundService
{
    public function record(PaymentTransaction $transaction, int $actorId, array $data): DigitalProductPaymentRefund
    {
        return DB::transaction(function () use ($transaction, $actorId, $data): DigitalProductPaymentRefund {
            $transaction = PaymentTransaction::query()->with(['payable', 'refunds'])->lockForUpdate()->findOrFail($transaction->id);
            if ($transaction->status !== 'paid' || !$transaction->payable instanceof StorefrontOrder) {
                throw ValidationException::withMessages(['transaction' => __('Only paid Digital Product transactions can be refunded.')]);
            }
            $existing = $transaction->refunds->firstWhere('external_reference', $data['external_reference']);
            if ($existing) {
                return $existing;
            }
            /** @var StorefrontOrder $order */
            $order = $transaction->payable()->with('product')->lockForUpdate()->firstOrFail();
            $refunded = (int) $transaction->refunds->sum('amount_cents');
            $amount = (int) $data['amount_cents'];
            if ($amount > $order->gross_amount_cents - $refunded) {
                throw ValidationException::withMessages(['amount_cents' => __('The refund exceeds the remaining paid amount.')]);
            }

            $isFull = $refunded + $amount === $order->gross_amount_cents;
            $earningsAlreadyReversed = (int) $transaction->refunds->sum('creator_earnings_reversal_cents');
            $feesAlreadyReversed = (int) $transaction->refunds->sum('platform_fee_reversal_cents');
            $creatorReversal = $isFull
                ? $order->creator_earnings_cents - $earningsAlreadyReversed
                : (int) round($order->creator_earnings_cents * ($amount / $order->gross_amount_cents));
            $feeReversal = $isFull
                ? $order->platform_fee_cents - $feesAlreadyReversed
                : (int) round($order->platform_fee_cents * ($amount / $order->gross_amount_cents));

            $refund = DigitalProductPaymentRefund::create([
                'payment_transaction_id' => $transaction->id,
                'storefront_order_id' => $order->id,
                'recorded_by' => $actorId,
                'amount_cents' => $amount,
                'creator_earnings_reversal_cents' => $creatorReversal,
                'platform_fee_reversal_cents' => $feeReversal,
                'currency' => $order->currency,
                'external_reference' => $data['external_reference'] ?? null,
                'reason' => $data['reason'],
                'status' => DigitalProductPaymentRefund::STATUS_COMPLETED,
                'refunded_at' => $data['refunded_at'] ?? now(),
            ]);

            $this->recordLegacyFinanceEntry($order, $refund, $creatorReversal);

            if ($order->isPlatformCollected()) {
                $this->postLedgerRefund(
                    $order,
                    new RefundBreakdown(
                        grossCents: $amount,
                        creatorCents: $creatorReversal,
                        feeCents: $feeReversal,
                        refundId: $refund->id,
                    ),
                );
            }

            if ($isFull) {
                $this->revokeCustomerAccess($order);
            }

            return $refund;
        });
    }

    /**
     * Executes a full or partial refund for a platform-collected storefront order.
     */
    public function refundPlatformOrder(PlatformOrderRefundRequest $request): DigitalProductPaymentRefund
    {
        $prepared = DB::transaction(function () use ($request): array {
            /** @var StorefrontOrder $order */
            $order = StorefrontOrder::query()
                ->with(['product', 'refunds', 'latestPaymentAttempt'])
                ->lockForUpdate()
                ->findOrFail($request->order->id);

            $this->validatePlatformOrderForRefund($order);

            $existing = $this->findExistingOrderRefund($order, $request->externalReference);
            if ($existing !== null) {
                return ['refund' => $existing, 'order' => $order, 'reversals' => null, 'done' => $existing->status === DigitalProductPaymentRefund::STATUS_COMPLETED];
            }

            $this->assertNewProviderRefundHasPaymentReference($request, $order);

            $alreadyRefunded = (int) $order->refunds
                ->whereIn('status', [DigitalProductPaymentRefund::STATUS_COMPLETED, DigitalProductPaymentRefund::STATUS_PENDING])
                ->sum('amount_cents');
            $this->validateRefundAmount($request->amountCents, (int) $order->gross_amount_cents, $alreadyRefunded);

            $reversals = $this->calculateReversals($order, $request->amountCents, $alreadyRefunded);
            $externalRef = $request->externalReference ?: ('ref_' . Str::random(14));

            $refund = DigitalProductPaymentRefund::create([
                'payment_transaction_id' => null,
                'storefront_order_id' => $order->id,
                'recorded_by' => $request->actorId,
                'amount_cents' => $request->amountCents,
                'creator_earnings_reversal_cents' => $reversals['creator'],
                'platform_fee_reversal_cents' => $reversals['fee'],
                'currency' => $order->currency ?: 'ETB',
                'external_reference' => $externalRef,
                'chapa_refund_reference' => null,
                'reason' => $request->reason,
                'status' => DigitalProductPaymentRefund::STATUS_PENDING,
                'refunded_at' => null,
            ]);

            return ['refund' => $refund, 'order' => $order, 'reversals' => $reversals, 'done' => false];
        }, 3);

        /** @var DigitalProductPaymentRefund $refund */
        $refund = $prepared['refund'];
        if ($prepared['done']) {
            return $refund;
        }

        /** @var StorefrontOrder $order */
        $order = $prepared['order'];
        $needsProviderCall = $request->callProvider
            && $order->isPlatformCollected()
            && $refund->status === DigitalProductPaymentRefund::STATUS_PENDING;

        $providerRef = $refund->chapa_refund_reference;
        if ($needsProviderCall) {
            try {
                $providerRef = $this->executeProviderRefund(
                    $order,
                    (int) $refund->amount_cents,
                    (string) $refund->external_reference,
                    (string) $refund->reason,
                    "refund:{$refund->id}:{$refund->external_reference}",
                );
            } catch (RuntimeException $e) {
                if (str_starts_with($e->getMessage(), 'Chapa refund rejected:')) {
                    $refund->update(['status' => DigitalProductPaymentRefund::STATUS_FAILED]);
                }
                throw $e;
            }
        }

        return DB::transaction(function () use ($refund, $order, $providerRef): DigitalProductPaymentRefund {
            // Lock creator before order & journal lines to match PayoutRequestService::create() lock order.
            User::query()->whereKey($order->creator_id)->lockForUpdate()->first();

            /** @var StorefrontOrder $lockedOrder */
            $lockedOrder = StorefrontOrder::query()
                ->with(['product', 'refunds'])
                ->lockForUpdate()
                ->findOrFail($order->id);

            $lockedRefund = DigitalProductPaymentRefund::query()->lockForUpdate()->findOrFail($refund->id);
            if ($lockedRefund->status === DigitalProductPaymentRefund::STATUS_COMPLETED) {
                return $lockedRefund;
            }

            $lockedRefund->update([
                'status' => DigitalProductPaymentRefund::STATUS_COMPLETED,
                'chapa_refund_reference' => $providerRef,
                'refunded_at' => now(),
            ]);

            if ($lockedOrder->isPlatformCollected()) {
                $this->recordLegacyFinanceEntry($lockedOrder, $lockedRefund, (int) $lockedRefund->creator_earnings_reversal_cents);
                $this->postLedgerRefund(
                    $lockedOrder,
                    new RefundBreakdown(
                        grossCents: (int) $lockedRefund->amount_cents,
                        creatorCents: (int) $lockedRefund->creator_earnings_reversal_cents,
                        feeCents: (int) $lockedRefund->platform_fee_reversal_cents,
                        refundId: $lockedRefund->id,
                    ),
                );
            }

            $completedRefunded = (int) $lockedOrder->refunds()
                ->where('status', DigitalProductPaymentRefund::STATUS_COMPLETED)
                ->sum('amount_cents');
            $fullyRefunded = $completedRefunded >= (int) $lockedOrder->gross_amount_cents;
            if ($fullyRefunded) {
                $lockedOrder->update(['status' => 'refunded']);
                $this->revokeCustomerAccess($lockedOrder);
            }

            app(CreatorFinanceNotifications::class)->refund($lockedOrder, $lockedRefund, $fullyRefunded);

            return $lockedRefund->fresh();
        }, 3);
    }

    private function validatePlatformOrderForRefund(StorefrontOrder $order): void
    {
        if (!$order->isPaid() && $order->status !== 'refunded') {
            throw ValidationException::withMessages(['order' => __('Only paid orders can be refunded.')]);
        }
    }

    private function findExistingOrderRefund(StorefrontOrder $order, ?string $externalReference): ?DigitalProductPaymentRefund
    {
        if ($externalReference === null || trim($externalReference) === '') {
            return null;
        }

        return $order->refunds->firstWhere('external_reference', $externalReference);
    }

    private function validateRefundAmount(int $amountCents, int $grossCents, int $alreadyRefunded): void
    {
        if ($amountCents < 100) {
            throw ValidationException::withMessages(['amount_cents' => __('Refund amount must be at least 100 minor units (1 ETB).')]);
        }

        $remaining = $grossCents - $alreadyRefunded;
        if ($amountCents > $remaining) {
            throw ValidationException::withMessages(['amount_cents' => __('The refund exceeds the remaining paid amount.')]);
        }
    }

    /**
     * @return array{creator: int, fee: int, is_full: bool}
     */
    private function calculateReversals(StorefrontOrder $order, int $amountCents, int $alreadyRefunded): array
    {
        $isFull = ($alreadyRefunded + $amountCents) === (int) $order->gross_amount_cents;
        $earningsAlreadyReversed = (int) $order->refunds->sum('creator_earnings_reversal_cents');
        $feesAlreadyReversed = (int) $order->refunds->sum('platform_fee_reversal_cents');

        $gross = max(1, (int) $order->gross_amount_cents);
        $creatorReversal = $isFull
            ? (int) $order->creator_earnings_cents - $earningsAlreadyReversed
            : (int) round(((int) $order->creator_earnings_cents * $amountCents) / $gross);

        $feeReversal = $isFull
            ? (int) $order->platform_fee_cents - $feesAlreadyReversed
            : (int) round(((int) $order->platform_fee_cents * $amountCents) / $gross);

        return [
            'creator' => $creatorReversal,
            'fee' => $feeReversal,
            'is_full' => $isFull,
        ];
    }

    private function assertNewProviderRefundHasPaymentReference(PlatformOrderRefundRequest $request, StorefrontOrder $order): void
    {
        // Do not reserve an impossible provider refund; the explicit
        // record-only path keeps its existing behavior.
        if ($request->callProvider && $order->isPlatformCollected()) {
            $this->providerPaymentReference($order);
        }
    }

    private function providerPaymentReference(StorefrontOrder $order): string
    {
        $reference = trim((string) $order->latestPaymentAttempt?->chapa_reference);
        if ($reference === '') {
            $reference = trim((string) $order->chapa_tx_ref);
        }
        if ($reference === '') {
            throw ValidationException::withMessages([
                'order' => __('The original Chapa payment reference is missing. Reconcile the payment before attempting a provider refund.'),
            ]);
        }

        return $reference;
    }

    private function executeProviderRefund(
        StorefrontOrder $order,
        int $amountCents,
        string $reference,
        string $reason,
        ?string $idempotencyKey = null,
    ): ?string
    {
        $paymentRef = $this->providerPaymentReference($order);

        $client = app(LinketChapaManager::class)->platformClient();
        $response = $client->refunds()->create([
            'payment_reference' => $paymentRef,
            'merchant_reference' => $reference,
            'amount' => $amountCents,
            'reason' => mb_substr($reason, 0, 400),
        ], $idempotencyKey ?: $reference);

        if (!$response->operationSucceeded()) {
            throw new RuntimeException('Chapa refund rejected: ' . ($response->message() ?? 'Unknown provider error.'));
        }

        $data = $response->data();

        return is_array($data) && is_string($data['reference'] ?? null) ? $data['reference'] : null;
    }

    private function recordLegacyFinanceEntry(StorefrontOrder $order, DigitalProductPaymentRefund $refund, int $creatorReversal): void
    {
        $credit = $order->earningsLedger()->where('entry_type', 'sale')->first();
        app(DigitalProductFinance::class)->record(
            $order->product?->workspace_id,
            $order->creator_id,
            "refund:{$refund->id}",
            'refund',
            -$creatorReversal,
            $order->currency ?: 'ETB',
            [
                'storefront_order_id' => $order->id,
                'available_at' => $credit?->available_at ?? now(),
                'description' => __('Recorded customer refund'),
                'metadata' => ['refund_id' => $refund->id],
            ],
        );
    }

    private function postLedgerRefund(StorefrontOrder $order, RefundBreakdown $breakdown): void
    {
        app(CreatorLedgerService::class)->recordRefund($order, $breakdown);
    }

    private function revokeCustomerAccess(StorefrontOrder $order): void
    {
        app(\App\TelegramAccess\TelegramAccessCommerce::class)->revokeFullRefund($order);
        $order->entitlements()->update(['revoked_at' => now()]);
        ProductReview::query()
            ->where('storefront_order_id', $order->id)
            ->delete();
        app(\App\Courses\Services\EnrollmentService::class)->revokeForOrder($order);
    }
}
