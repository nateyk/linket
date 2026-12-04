<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\Support\EtbMajorAmount;
use InvalidArgumentException;

final class MarketplaceProviderCsvRow
{
    private const HEADER = ['reference', 'amount_major', 'currency', 'status'];
    private const FEE_HEADER = ['reference', 'amount_major', 'currency', 'status', 'net_amount_major', 'charge_major'];

    public function header(array|false $header, string $group): array
    {
        if ($header === false) {
            throw new InvalidArgumentException('Provider CSV header is missing.');
        }
        $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $header[0]);
        $allowed = $group === 'chapa_payouts' ? [self::HEADER, self::FEE_HEADER] : [self::HEADER];
        if (!in_array($header, $allowed, true)) {
            throw new InvalidArgumentException('Provider CSV must use a normalized header.');
        }

        return $header;
    }

    public function normalize(array $row, array $header): array
    {
        if (count($row) !== count($header)) {
            throw new InvalidArgumentException('Invalid provider CSV row width.');
        }
        [$reference, $amount, $currency, $status] = $row;
        $gross = $this->exactCents($amount, $currency);

        return [
            'reference' => $this->exactReference($reference),
            'amount_cents' => $gross,
            'currency' => $currency,
            'status' => strtolower(trim((string) $status)),
            ...$this->feeColumns($row, $currency),
        ];
    }

    private function feeColumns(array $row, string $currency): array
    {
        if (count($row) === count(self::HEADER)) {
            return [];
        }
        if ($row[4] === '' && $row[5] === '') {
            return [];
        }

        return [
            'net_amount_cents' => $this->exactCents($row[4], $currency),
            'charge_cents' => $this->exactCents($row[5], $currency),
        ];
    }

    private function exactReference(mixed $reference): string
    {
        if (trim((string) $reference) !== $reference) {
            throw new InvalidArgumentException('Provider reference must be copied exactly.');
        }

        return $reference;
    }

    private function exactCents(mixed $amount, mixed $currency): int
    {
        $cents = EtbMajorAmount::cents($amount);
        if ($cents === null || $currency !== 'ETB') {
            throw new InvalidArgumentException('Provider CSV requires exact ETB major-unit amounts.');
        }

        return $cents;
    }
}
