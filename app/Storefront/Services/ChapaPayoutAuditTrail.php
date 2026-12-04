<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Support\EtbMajorAmount;
use Illuminate\Support\Facades\DB;

/** Append-only operational evidence; never stores callback bodies or credentials. */
final class ChapaPayoutAuditTrail
{
    /** @param array{error_code?: string|null, http_status?: int|null} $details */
    public function record(StorefrontPayoutIntent $intent, string $source, string $outcome, array $details = []): void
    {
        $money = $this->verifiedMoney($intent, $source);
        DB::table('storefront_payout_verification_events')->insert([
            'payout_intent_id' => $intent->id,
            'source' => $source,
            'outcome' => $outcome,
            'intent_status' => $intent->status,
            'approved_amount_cents' => $intent->amount_cents,
            'currency' => $intent->currency,
            'merchant_mode' => $intent->merchant_mode,
            ...$money,
            'error_code' => $details['error_code'] ?? null,
            'http_status' => $details['http_status'] ?? null,
            'next_verification_at' => $intent->next_verification_at,
            'created_at' => now(),
        ]);
    }

    private function verifiedMoney(StorefrontPayoutIntent $intent, string $source): array
    {
        $evidence = $intent->verification_data ?? [];
        if (!in_array($source, ['verification', 'settlement'], true)
            || strtolower((string) ($evidence['status'] ?? '')) !== 'success') {
            return [];
        }

        $data = ChapaV1TransferVerificationGuard::verifiedTransferDetails($evidence);

        return [
            'provider_amount_cents' => EtbMajorAmount::cents($data['amount'] ?? null),
            'provider_charge_cents' => EtbMajorAmount::cents($data['charge'] ?? null),
        ];
    }
}
