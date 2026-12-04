<?php

namespace App\Storefront\Resources;

use App\Storefront\ChapaPayoutService;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Services\PayoutLifecyclePresentation;
use App\Storefront\Services\AdminPayoutMonitoring;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin PayoutRequest */
class AdminPayoutRequestResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        // Never include full receiving destinations or internal notes in the
        // paginated queue; admins inspect them on the protected review route.
        $canReviewDetail = $request->user()?->can('admin.access')
            && $request->routeIs(
                'admin.withdrawals.review',
                'admin.withdrawals.update',
                'admin.withdrawals.submit-transfer',
                'admin.withdrawals.verify-settlement',
            );

        $resolvedMethodName = ChapaPayoutService::PAYOUT_BANK_OPTIONS[(string) $this->bank_code_snapshot]['name']
            ?? $this->withdrawal_method_name;

        return [
            'id' => $this->id,
            'amount_cents' => $this->amount_cents,
            'currency' => $this->currency,
            'account_holder_snapshot' => $this->account_holder_snapshot,
            'bank_code_snapshot' => $this->bank_code_snapshot,
            'masked_destination' => $this->maskedDestination(),
            'payout_method_label' => $this->payout_method_label,
            'withdrawal_method_name' => $resolvedMethodName,
            'withdrawal_method' => $this->whenLoaded('withdrawalMethod', fn() => [
                'id' => $this->withdrawalMethod?->id,
                'name' => $this->withdrawalMethod?->name,
                'code' => $this->withdrawalMethod?->code,
                'minimum_amount_cents' => $this->withdrawalMethod?->minimum_amount_cents,
                'maximum_amount_cents' => $this->withdrawalMethod?->maximum_amount_cents,
                'destination_label' => $this->withdrawalMethod?->destination_label,
                'instructions' => $this->withdrawalMethod?->instructions,
            ]),
            'payout_destination' => $this->when($canReviewDetail, fn () => $this->payout_destination),
            'status' => $this->status,
            'transfer_reference' => $this->when($canReviewDetail, fn () => $this->transfer_reference),
            'admin_notes' => $this->when($canReviewDetail, fn () => $this->admin_notes),
            'rejection_reason' => $this->rejection_reason,
            'created_at' => $this->created_at,
            'processing_at' => $this->processing_at,
            'paid_at' => $this->paid_at,
            'rejected_at' => $this->rejected_at,
            'cancelled_at' => $this->cancelled_at,
            'creator' => $this->whenLoaded('creator', fn() => [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'email' => $this->creator->email,
            ]),
            'processor' => $this->whenLoaded('processor', fn() => [
                'id' => $this->processor->id,
                'name' => $this->processor->name,
            ]),
            'activities' => $this->whenLoaded('activities', fn () => app(PayoutLifecyclePresentation::class)->activities($this->resource, $canReviewDetail)),
            'settlement_amounts' => $this->when($canReviewDetail && $this->relationLoaded('latestPayoutIntent'), fn () => app(PayoutLifecyclePresentation::class)->settlement($this->resource)),
            'payoutMethod' => $this->whenLoaded('payoutMethod', fn() => [
                'id' => $this->payoutMethod?->id,
                'type' => $this->payoutMethod?->type,
                'account_holder' => $this->payoutMethod?->account_holder,
                'display_label' => $this->payoutMethod?->display_label,
            ]),
            'payout_monitoring' => $this->when($canReviewDetail && $this->relationLoaded('latestPayoutIntent'), fn () => $this->latestPayoutIntent ? app(AdminPayoutMonitoring::class)->detail($this->latestPayoutIntent) : null),
            'payout_mode' => $this->when($canReviewDetail, fn () => app(\App\Storefront\Services\ChapaV1PayoutMode::class)->status()),
            'admin_step_up_required' => $this->when($canReviewDetail, fn () => (bool) config('services.chapa.admin_payout_step_up_required', false)),
            'latest_payout_intent' => $this->whenLoaded('latestPayoutIntent', fn() => [
                'status' => $this->latestPayoutIntent?->status,
                'provider_status' => $this->latestPayoutIntent?->providerStatus(),
                ...($canReviewDetail ? [
                    'id' => $this->latestPayoutIntent?->id,
                    'merchant_reference' => $this->latestPayoutIntent?->merchant_reference,
                    'chapa_reference' => $this->latestPayoutIntent?->chapa_reference,
                    'verified_at' => $this->latestPayoutIntent?->verified_at,
                    'last_error' => $this->latestPayoutIntent?->last_error,
                ] : []),
            ]),
        ];
    }
}
