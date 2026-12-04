<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use App\Storefront\Support\EtbMajorAmount;
use InvalidArgumentException;

/** Offline normalized ETB exports only; never reads local payment records or calls a provider. */
final class MarketplaceProviderCsvEvidence
{
    private const HEADER = ['reference', 'amount_major', 'currency', 'status'];
    private const FILES = [
        'chapa_payments' => 'payments.csv',
        'chapa_refunds' => 'refunds.csv',
        'chapa_payouts' => 'payouts.csv',
    ];
    private const MAX_FILE_BYTES = 5 * 1024 * 1024;

    public function read(string $directory): array
    {
        if (!is_dir($directory)) {
            throw new InvalidArgumentException('Provider CSV directory is missing.');
        }

        $evidence = ['schema_version' => 1, 'scope' => 'complete_marketplace_history'];
        foreach (self::FILES as $group => $filename) {
            $evidence[$group] = $this->readFile(rtrim($directory, DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR.$filename);
        }

        return $evidence;
    }

    private function readFile(string $path): array
    {
        $stream = $this->openFile($path);
        try {
            $this->validateHeader(fgetcsv($stream, 0, ',', '"', ''));
            $rows = [];
            while (($row = fgetcsv($stream, 0, ',', '"', '')) !== false) {
                $rows[] = $this->normalizeRow($row);
            }
            if (!feof($stream)) {
                throw new InvalidArgumentException('Provider CSV could not be read completely.');
            }

            return $rows;
        } finally {
            fclose($stream);
        }
    }

    private function openFile(string $path)
    {
        $this->assertReadableFile($path);
        $stream = @fopen($path, 'rb');
        if ($stream === false) {
            throw new InvalidArgumentException('Provider CSV cannot be opened.');
        }

        return $stream;
    }

    private function assertReadableFile(string $path): void
    {
        if (!is_file($path)) {
            throw new InvalidArgumentException('Required provider CSV is not a regular file.');
        }
        $size = @filesize($path);
        if (!is_int($size)) {
            throw new InvalidArgumentException('Provider CSV size cannot be measured.');
        }
        $this->assertSizeLimit($size);
    }

    private function assertSizeLimit(int $size): void
    {
        if ($size > self::MAX_FILE_BYTES) {
            throw new InvalidArgumentException('Provider CSV exceeds the file size limit or cannot be measured.');
        }
    }

    private function validateHeader(array|false $header): void
    {
        if ($header === false) {
            throw new InvalidArgumentException('Provider CSV header is missing.');
        }
        $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $header[0]);
        if ($header !== self::HEADER) {
            throw new InvalidArgumentException('Provider CSV must use the normalized four-column header.');
        }
    }

    private function normalizeRow(array $row): array
    {
        if (count($row) !== count(self::HEADER)) {
            throw new InvalidArgumentException('Invalid provider CSV row width.');
        }
        [$reference, $amount, $currency, $status] = $row;
        return [
            'reference' => $this->exactReference($reference),
            'amount_cents' => $this->exactCents($amount, $currency),
            'currency' => $currency,
            'status' => strtolower(trim((string) $status)),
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
