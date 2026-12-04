<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use InvalidArgumentException;

/** Explicit gross/net/charge evidence, never a guessed fee or alternate amount match. */
final class PayoutFeeEvidence
{
    public static function normalize(array $row, int $gross, string $group): ?array
    {
        if (!array_key_exists('net_amount_cents', $row) && !array_key_exists('charge_cents', $row)) {
            return null;
        }
        if ($group !== 'chapa_payouts') {
            throw new InvalidArgumentException('Payout fee evidence is only supported for payouts.');
        }

        $net = self::cents($row['net_amount_cents'] ?? null);
        $fee = self::cents($row['charge_cents'] ?? null);
        if (!PayoutSettlementAmounts::matchesGross($gross, $net, $fee)) {
            throw new InvalidArgumentException('Provider net payout and charge must reconcile to gross.');
        }

        return ['net_amount_cents' => $net, 'charge_cents' => $fee];
    }

    private static function cents(mixed $value): int
    {
        if (!is_int($value) || $value < 0) {
            throw new InvalidArgumentException('Provider fee evidence requires nonnegative integer cents.');
        }

        return $value;
    }

    public static function compare(?array $provided, ?array $verified): string
    {
        if ($provided === $verified) {
            return 'matched';
        }
        if ($verified === null) {
            return 'fee_breakdown_unverified';
        }
        if ($provided === null) {
            return 'fee_breakdown_missing';
        }

        return 'fee_breakdown_mismatch';
    }
}
