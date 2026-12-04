<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Support\EtbMajorAmount;
use RuntimeException;

/** Only expose a deducted fee and net payout when saved verified evidence proves the split. */
final class PayoutSettlementAmounts
{
    public static function fromIntent(?StorefrontPayoutIntent $intent): ?array
    {
        if (!$intent?->isSuccessful() || !$intent->verified_at) {
            return null;
        }

        try {
            $data = ChapaV1TransferVerificationGuard::verifiedTransferDetails($intent->verification_data ?? []);
        } catch (RuntimeException) {
            return null;
        }

        return self::deductedAmounts($intent, $data);
    }

    private static function deductedAmounts(StorefrontPayoutIntent $intent, array $data): ?array
    {
        if (!in_array(strtolower((string) ($data['status'] ?? '')), ['success', 'successful', 'completed', 'paid'], true)) {
            return null;
        }
        if (strtoupper((string) ($data['currency'] ?? '')) !== strtoupper($intent->currency)) {
            return null;
        }
        $net = EtbMajorAmount::cents($data['amount'] ?? null);
        $fee = EtbMajorAmount::cents($data['charge'] ?? null);
        if (!self::matchesGross($intent->amount_cents, $net, $fee)) {
            return null;
        }

        return ['net_amount_cents' => $net, 'charge_cents' => $fee];
    }

    public static function matchesGross(int $gross, ?int $net, ?int $fee): bool
    {
        return $net !== null && $fee !== null && $net > 0 && $gross - $net === $fee;
    }
}
