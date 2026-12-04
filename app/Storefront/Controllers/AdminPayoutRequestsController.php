<?php

declare(strict_types=1);

namespace App\Storefront\Controllers;

use App\Storefront\ChapaPayoutService;
use App\Storefront\Models\DigitalProductWithdrawalMethod;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\PayoutRequestService;
use App\Storefront\Resources\AdminPayoutRequestResource;
use App\Storefront\Services\AdminPayoutTransferStatusFilter;
use App\Storefront\Services\AdminPayoutStepUp;
use App\Storefront\Services\StorefrontPayoutProcessingService;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

class AdminPayoutRequestsController extends Controller
{
    public function index()
    {
        Gate::authorize('admin.access');
        request()->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'creator' => ['nullable', 'integer', 'min:1'],
            'status' => ['nullable', 'in:requested,processing,paid,rejected,cancelled'],
            'withdrawal_method' => ['nullable', 'string', 'max:190'],
            'transfer_status' => ['nullable', 'in:not_started,submitted,provider_pending,requires_action,successful,failed,needs_review'],
            'sort' => ['nullable', 'string', 'max:40'],
            'perPage' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $withdrawalMethods = $this->filterableWithdrawalMethods();

        [$sortColumn, $sortDirection] = $this->resolveSort((string) request('sort', ''));

        $payouts = PayoutRequest::query()
            ->with(['creator', 'withdrawalMethod', 'latestPayoutIntent'])
            ->orderBy($sortColumn, $sortDirection);

        if (request()->filled('search')) {
            $searchTerm = '%'.addcslashes((string) request('search'), '%_\\').'%';
            $payouts->where(function (Builder $query) use ($searchTerm): void {
                $query->where('id', 'like', $searchTerm)
                    ->orWhere('creator_id', 'like', $searchTerm)
                    ->orWhere('payout_method_label', 'like', $searchTerm)
                    ->orWhere('withdrawal_method_name', 'like', $searchTerm)
                    ->orWhereHas('creator', fn (Builder $creator) => $creator
                        ->where('name', 'like', $searchTerm)
                        ->orWhere('email', 'like', $searchTerm));
            });
        }

        if (request()->filled('date_from')) {
            $dateFrom = Carbon::parse((string) request('date_from'))->startOfDay();
            $payouts->where('created_at', '>=', $dateFrom);
        }

        if (request()->filled('date_to')) {
            $dateTo = Carbon::parse((string) request('date_to'))->endOfDay();
            $payouts->where('created_at', '<=', $dateTo);
        }

        if (request()->filled('creator')) {
            $payouts->where('creator_id', request('creator'));
        }

        if (request()->filled('status')) {
            $payouts->where('status', request('status'));
        }

        if (request()->filled('withdrawal_method')) {
            $this->applyWithdrawalMethodFilter($payouts, (string) request('withdrawal_method'));
        }

        if (request()->filled('transfer_status')) {
            AdminPayoutTransferStatusFilter::apply($payouts, (string) request('transfer_status'));
        }

        $counters = $this->withdrawalCounters($payouts);

        $paginated = $payouts->paginate((int) request('perPage', 50));
        $paginated->appends(request()->only(['search', 'date_from', 'date_to', 'creator', 'status', 'withdrawal_method', 'transfer_status', 'sort']));

        return AdminPayoutRequestResource::collection($paginated)->additional([
            'meta' => [
                'counters' => $counters,
                'withdrawal_methods' => $withdrawalMethods,
            ],
        ]);
    }

    /**
     * @return array{0: string, 1: 'asc'|'desc'}
     */
    private function resolveSort(string $sort): array
    {
        if ($sort === '') {
            return ['id', 'desc'];
        }

        [$column, $direction] = array_pad(explode(':', $sort, 2), 2, 'desc');
        $allowedColumns = ['id', 'amount_cents', 'created_at'];

        $safeColumn = in_array($column, $allowedColumns, true) ? $column : 'id';
        $safeDirection = strtolower($direction) === 'asc' ? 'asc' : 'desc';

        return [$safeColumn, $safeDirection];
    }

    /**
     * @return array<int, array{id: string, code: string, name: string}>
     */
    private function filterableWithdrawalMethods(): array
    {
        $options = [];
        foreach (ChapaPayoutService::PAYOUT_BANK_OPTIONS as $code => $option) {
            $options[] = [
                'id' => $code,
                'code' => $code,
                'name' => $option['name'],
            ];
        }

        foreach (DigitalProductWithdrawalMethod::query()->where('code', 'other')->get() as $custom) {
            $options[] = [
                'id' => 'method_'.$custom->id,
                'code' => $custom->name,
                'name' => $custom->name,
            ];
        }

        return $options;
    }

    /**
     * @param Builder<PayoutRequest> $query
     */
    private function applyWithdrawalMethodFilter(Builder $query, string $filter): void
    {
        $bankOption = ChapaPayoutService::PAYOUT_BANK_OPTIONS[$filter] ?? null;

        if ($bankOption !== null) {
            $query->where(function (Builder $q) use ($filter, $bankOption): void {
                $q->where('bank_code_snapshot', $filter)
                    ->orWhere(function (Builder $legacy) use ($bankOption): void {
                        $legacy->whereNull('bank_code_snapshot')
                            ->where('withdrawal_method_name', $bankOption['name']);
                    });
            });

            return;
        }

        $query->where(function (Builder $q) use ($filter): void {
            $q->where('withdrawal_method_name', $filter)
                ->orWhere('bank_code_snapshot', $filter);
        });
    }

    /**
     * Aggregate the filtered queue in SQL without loading every financial row
     * or adding together different currencies.
     *
     * @param Builder<PayoutRequest> $query
     * @return array<string, array{total: int, amounts_by_currency: array<string, int>}>
     */
    private function withdrawalCounters(Builder $query): array
    {
        $rows = (clone $query)
            ->withoutEagerLoads()
            ->reorder()
            ->selectRaw('status, currency, COUNT(*) AS request_count, SUM(amount_cents) AS total_cents')
            ->groupBy('status', 'currency')
            ->get();

        $counters = [];
        foreach (['requested', 'processing', 'paid', 'rejected', 'cancelled'] as $status) {
            $matching = $rows->where('status', $status);
            $counters[$status] = [
                'total' => (int) $matching->sum('request_count'),
                'amounts_by_currency' => $matching
                    ->mapWithKeys(fn ($row): array => [(string) $row->currency => (int) $row->total_cents])
                    ->all(),
            ];
        }

        return $counters;
    }

    public function review(PayoutRequest $payoutRequest): AdminPayoutRequestResource
    {
        Gate::authorize('admin.access');

        return new AdminPayoutRequestResource(
            $payoutRequest->load(['creator', 'withdrawalMethod', 'activities.actor', 'latestPayoutIntent', 'payoutMethod'])
        );
    }

    public function update(Request $request, PayoutRequest $payoutRequest)
    {
        Gate::authorize('admin.access');

        $request->validate([
            'status' => ['required', 'string', 'in:requested,processing,paid,rejected,cancelled'],
        ]);

        if ($request->status === $payoutRequest->status) {
            return response()->json(['message' => __('The status is not changed')], 422);
        }

        try {
            $action = match ($request->status) {
                'processing' => 'start_processing',
                'paid' => 'mark_paid',
                'rejected' => 'reject',
                'cancelled' => 'cancel',
                default => throw ValidationException::withMessages(['status' => __('Unsupported payout action.')]),
            };

            $data = [
                'note' => $request->input('note'),
            ];

            if ($request->status === 'paid') {
                $data['transfer_reference'] = $request->validate(['transfer_reference' => 'required|string|max:190'])['transfer_reference'];
            } elseif ($request->status === 'rejected') {
                $data['reason'] = $request->validate(['reason' => 'required|string|max:2000'])['reason'];
            }

            $payoutRequest = app(PayoutRequestService::class)->transition($payoutRequest, $action, $request->user()->id, $data);
        } catch (ValidationException $e) {
            throw $e;
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return new AdminPayoutRequestResource($payoutRequest->fresh(['creator', 'withdrawalMethod', 'activities.actor', 'latestPayoutIntent', 'payoutMethod']));
    }

    public function submitTransfer(Request $request, PayoutRequest $payoutRequest): JsonResponse
    {
        Gate::authorize('admin.access');
        app(AdminPayoutStepUp::class)->confirm($request, $payoutRequest);

        try {
            $intent = app(PayoutRequestService::class)->submitChapaPayout($payoutRequest, $request->user()->id);

            return response()->json([
                'message' => match ($intent->status) {
                    'provider_pending' => __('Chapa queued the transfer; verify settlement before marking it paid.'),
                    'submitted' => __('Transfer submission is uncertain. Verify this reference with Chapa; do not resend.'),
                    default => __('Payout transfer status requires administrator review.'),
                },
                'data' => new AdminPayoutRequestResource($payoutRequest->fresh(['creator', 'withdrawalMethod', 'activities.actor', 'latestPayoutIntent', 'payoutMethod'])),
                'intent_id' => $intent->id,
                'merchant_reference' => $intent->merchant_reference,
            ]);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function verifySettlement(Request $request, PayoutRequest $payoutRequest): JsonResponse
    {
        Gate::authorize('admin.access');

        $intent = $payoutRequest->latestPayoutIntent;
        if (!$intent) {
            return response()->json(['message' => __('No payout transfer found to verify.')], 422);
        }

        try {
            $intent = app(StorefrontPayoutProcessingService::class)->verifyPayout($intent);

            $message = match ($intent->status) {
                StorefrontPayoutIntent::STATUS_SUCCESSFUL => __('Payout transfer settled and marked as paid.'),
                StorefrontPayoutIntent::STATUS_FAILED => __('Payout transfer failed with provider.'),
                StorefrontPayoutIntent::STATUS_PROVIDER_PENDING => __('Transfer is still processing with Chapa/bank. Recheck in a few minutes.'),
                StorefrontPayoutIntent::STATUS_SUBMITTED => __('Transfer submitted; awaiting provider confirmation.'),
                default => __('Payout settlement checked.'),
            };

            return response()->json([
                'message' => $message,
                'data' => new AdminPayoutRequestResource($payoutRequest->fresh(['creator', 'withdrawalMethod', 'activities.actor', 'latestPayoutIntent', 'payoutMethod'])),
                'intent_status' => $intent->status,
            ]);
        } catch (\Throwable $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function destroy(PayoutRequest $payoutRequest)
    {
        Gate::authorize('admin.access');

        abort(403, __('Payout requests cannot be deleted to preserve financial audit records.'));
    }
}
