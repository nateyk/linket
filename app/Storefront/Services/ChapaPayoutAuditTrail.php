<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\Models\StorefrontPayoutIntent;
use Illuminate\Support\Facades\DB;

/** Append-only operational evidence; never stores callback bodies or credentials. */
final class ChapaPayoutAuditTrail
{
    /** @param array{error_code?: string|null, http_status?: int|null} $details */
    public function record(StorefrontPayoutIntent $intent, string $source, string $outcome, array $details = []): void
    {
        DB::table('storefront_payout_verification_events')->insert([
            'payout_intent_id' => $intent->id,
            'source' => $source,
            'outcome' => $outcome,
            'intent_status' => $intent->status,
            'error_code' => $details['error_code'] ?? null,
            'http_status' => $details['http_status'] ?? null,
            'next_verification_at' => $intent->next_verification_at,
            'created_at' => now(),
        ]);
    }
}
