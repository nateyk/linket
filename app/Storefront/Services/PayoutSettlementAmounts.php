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
            $data = ChapaV1TransferVerificationGuard::verifiedTransferDetails((array) $intent->verification_data);
        } catch (RuntimeException) {
            return null;
        }

        return self::deductedAmounts($intent, $data);
    }

    private static function deductedAmounts(StorefrontPayoutIntent $intent, array $data): ?array
    {
        if (!self::hasSettledCurrency($intent, $data)) {
            return null;
        }
        $net = EtbMajorAmount::cents(data_get($data, 'amount'));
        $fee = EtbMajorAmount::cents(data_get($data, 'charge'));
        if (!self::matchesGross($intent->amount_cents, $net, $fee)) {
            return null;
        }

        return ['net_amount_cents' => $net, 'charge_cents' => $fee];
    }

    private static function hasSettledCurrency(StorefrontPayoutIntent $intent, array $data): bool
    {
        $status = strtolower((string) data_get($data, 'status'));
        $currency = strtoupper((string) data_get($data, 'currency'));

        return in_array($status, ['success', 'successful', 'completed', 'paid'], true)
            && $currency === strtoupper($intent->currency);
    }

    public static function matchesGross(int $gross, ?int $net, ?int $fee): bool
    {
        return $net !== null && $fee !== null && $net > 0 && $gross - $net === $fee;
    }
}
