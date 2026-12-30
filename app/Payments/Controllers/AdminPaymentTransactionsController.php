<?php

namespace App\Payments\Controllers;

use App\Payments\Models\PaymentTransaction;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use Common\Billing\Subscription;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Gate;

class AdminPaymentTransactionsController extends Controller
{
    public function index(Request $request)
    {
        Gate::authorize('admin.access');

        $filters = $request->validate([
            'status' => 'nullable|in:pending,paid,failed',
            'purpose' => 'nullable|in:digital_product,subscription,subscription_initial,subscription_renewal',
            'search' => 'nullable|string|max:120',
            'date_from' => 'nullable|date_format:Y-m-d',
            'date_to' => [
                'nullable',
                'date_format:Y-m-d',
                ...($request->filled('date_from') ? ['after_or_equal:date_from'] : []),
            ],
            'perPage' => 'nullable|integer|min:1|max:100',
            'page' => 'nullable|integer|min:1',
        ]);

        $query = $this->filteredTransactions($filters);

        $transactions = (clone $query)
            ->with([
                'payable' => fn(MorphTo $morphTo) => $morphTo->morphWith([
                    StorefrontOrder::class => ['product', 'creator'],
                    Subscription::class => ['product', 'user'],
                ]),
            ])
            ->latest('created_at')
            ->orderByDesc('id')
            ->paginate($filters['perPage'] ?? 25)
            ->appends($filters)
            ->through(fn(PaymentTransaction $transaction) => $this->transactionResource($transaction));

        return response()->json([
            ...$transactions->toArray(),
            'summary' => $this->summary($query),
        ]);
    }

    /** @param array<string, mixed> $filters */
    private function filteredTransactions(array $filters): Builder
    {
        return PaymentTransaction::query()->where('gateway', 'chapa')
            ->when($filters['status'] ?? null, fn(Builder $query, string $status) => $query->where('status', $status))
            ->when($filters['purpose'] ?? null, fn(Builder $query, string $purpose) => $purpose === 'subscription'
                ? $query->whereIn('purpose', PaymentTransaction::SUBSCRIPTION_PURPOSES)
                : $query->where('purpose', $purpose))
            ->when($filters['date_from'] ?? null, fn(Builder $query, string $date) => $query->whereDate('created_at', '>=', $date))
            ->when($filters['date_to'] ?? null, fn(Builder $query, string $date) => $query->whereDate('created_at', '<=', $date))
            ->when($filters['search'] ?? null, function (Builder $query, string $search): void {
                $term = '%'.addcslashes($search, '%_\\').'%';
                $query->where(function (Builder $query) use ($term): void {
                    $query->where('tx_ref', 'like', $term)
                        ->orWhere('gateway_transaction_id', 'like', $term)
                        ->orWhere('buyer_email', 'like', $term);
                });
            });
    }

    /**
     * Gross verified major-unit amounts are never summed across currencies.
     *
     * @return array{total_count: int, paid_count: int, pending_count: int, failed_count: int, paid_total: float, paid_totals_by_currency: object}
     */
    private function summary(Builder $query): array
    {
        $rows = (clone $query)
            ->selectRaw('status, UPPER(currency) AS currency, COUNT(*) AS transaction_count, SUM(amount) AS total_amount')
            ->groupBy('status')
            ->groupByRaw('UPPER(currency)')
            ->get();

        $paidTotals = $rows->where('status', 'paid')
            ->mapWithKeys(fn ($row): array => [$row->currency => (float) $row->total_amount])
            ->all();

        return [
            'total_count' => (int) $rows->sum('transaction_count'),
            'paid_count' => (int) $rows->where('status', 'paid')->sum('transaction_count'),
            'pending_count' => (int) $rows->where('status', 'pending')->sum('transaction_count'),
            'failed_count' => (int) $rows->where('status', 'failed')->sum('transaction_count'),
            // Keep the existing hard-coded ETB client safe during rollout.
            'paid_total' => $paidTotals['ETB'] ?? 0.0,
            'paid_totals_by_currency' => (object) $paidTotals,
        ];
    }

    private function transactionResource(PaymentTransaction $transaction): array
    {
        return [
            'id' => $transaction->id,
            'uuid' => $transaction->uuid,
            'tx_ref' => $transaction->tx_ref,
            'purpose' => $transaction->purpose,
            'amount' => (float) $transaction->amount,
            'currency' => $transaction->currency,
            'status' => $transaction->status,
            'gateway_transaction_id' => $transaction->gateway_transaction_id,
            'buyer_email' => $transaction->buyer_email,
            'buyer_name' => $transaction->buyer_name,
            'failure_reason' => data_get($transaction->verification_data, 'failure_reason'),
            'verified_at' => $transaction->verified_at?->toIso8601String(),
            'created_at' => $transaction->created_at?->toIso8601String(),
            'target' => $this->targetFor($transaction),
        ];
    }

    public function showAttempt(StorefrontPaymentAttempt $attempt)
    {
        Gate::authorize('admin.access');

        return response()->json([
            'reference' => $attempt->merchant_reference,
            'status' => $attempt->status,
            'amount_cents' => $attempt->amount_cents,
            'currency' => $attempt->currency,
        ]);
    }

    private function targetFor(PaymentTransaction $transaction): array
    {
        $payable = $transaction->payable;

        if ($payable instanceof StorefrontOrder) {
            return [
                'type' => 'digital_product',
                'name' => $payable->product?->title,
                'customer' => $transaction->buyer_email,
            ];
        }

        if ($payable instanceof Subscription) {
            return [
                'type' => 'subscription',
                'name' => $payable->product?->name,
                'customer' => $payable->user?->email,
            ];
        }

        return [
            'type' => 'unknown',
            'name' => null,
            'customer' => $transaction->buyer_email,
        ];
    }
}
