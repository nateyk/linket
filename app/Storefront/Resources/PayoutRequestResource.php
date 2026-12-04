<?php

namespace App\Storefront\Resources;

use App\Storefront\Models\PayoutRequest;
use App\Storefront\Services\PayoutLifecyclePresentation;
use Dedoc\Scramble\Attributes\SchemaName;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin PayoutRequest
 */
#[SchemaName('PayoutRequest')]
class PayoutRequestResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'amount_cents' => $this->amount_cents,
            'currency' => $this->currency,
            'account_holder_snapshot' => $this->account_holder_snapshot,
            'bank_code_snapshot' => $this->bank_code_snapshot,
            'masked_destination' => $this->maskedDestination(),
            'payout_method_label' => $this->payout_method_label,
            'withdrawal_method_name' => $this->withdrawal_method_name,
            'withdrawal_method' => $this->whenLoaded('withdrawalMethod', fn() => [
                'id' => $this->withdrawalMethod?->id,
                'name' => $this->withdrawalMethod?->name,
            ]),
            'status' => $this->status,
            'provider_status' => $this->latestPayoutIntent?->providerStatus(),
            'latest_payout_intent' => $this->whenLoaded('latestPayoutIntent', fn() => [
                'status' => $this->latestPayoutIntent?->status,
                'provider_status' => $this->latestPayoutIntent?->providerStatus(),
            ]),
            'paid_at' => $this->paid_at,
            'processing_at' => $this->processing_at,
            'rejected_at' => $this->rejected_at,
            'cancelled_at' => $this->cancelled_at,
            'transfer_reference' => $this->when(request()->user()?->can('admin.access'), $this->transfer_reference),
            'admin_notes' => $this->when(request()->user()?->can('admin.access'), $this->admin_notes),
            'rejection_reason' => $this->rejection_reason,
            'created_at' => $this->created_at,
            'creator' => $this->whenLoaded('creator', fn() => [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'email' => $this->creator->email,
            ]),
            'activities' => $this->whenLoaded('activities', fn () => app(PayoutLifecyclePresentation::class)->activities($this->resource, (bool) $request->user()?->can('admin.access'))),
            'settlement_amounts' => $this->when($this->relationLoaded('latestPayoutIntent'), fn () => app(PayoutLifecyclePresentation::class)->settlement($this->resource)),
        ];
    }
}
