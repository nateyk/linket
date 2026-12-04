<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\Models\StorefrontPayoutIntent;
use Illuminate\Support\Facades\DB;

final class AdminPayoutMonitoring
{
    public function detail(StorefrontPayoutIntent $intent): array
    {
        $events = DB::table('storefront_payout_verification_events')
            ->where('payout_intent_id', $intent->id)
            ->orderByDesc('id')
            ->limit(20)
            ->get(['id', 'source', 'outcome', 'intent_status', 'error_code', 'http_status',
                'approved_amount_cents', 'provider_amount_cents', 'provider_charge_cents', 'currency', 'created_at']);

        return [
            'health' => $this->health($intent),
            'merchant_mode' => $intent->merchant_mode,
            'verification_failures' => (int) $intent->verification_failures,
            'next_verification_at' => $intent->isPending() ? $intent->next_verification_at : null,
            'events' => $events,
        ];
    }

    public function health(StorefrontPayoutIntent $intent): string
    {
        if ($intent->status === StorefrontPayoutIntent::STATUS_REQUIRES_ACTION) {
            return 'needs_review';
        }
        if (!$intent->isPending()) {
            return 'inactive';
        }
        if ((int) $intent->verification_failures >= 3) {
            return 'needs_review';
        }
        if ($intent->created_at?->lte(now()->subHour())) {
            return 'needs_review';
        }

        return 'pending';
    }
}
