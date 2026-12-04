<?php

declare(strict_types=1);

namespace App\Storefront\Services;

use InvalidArgumentException;

/** Offline normalized ETB exports only; never reads local payment records or calls a provider. */
final class MarketplaceProviderCsvEvidence
{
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
            $evidence[$group] = $this->readFile(rtrim($directory, DIRECTORY_SEPARATOR).DIRECTORY_SEPARATOR.$filename, $group);
        }

        return $evidence;
    }

    private function readFile(string $path, string $group): array
    {
        $stream = $this->openFile($path);
        try {
            $parser = new MarketplaceProviderCsvRow();
            $header = $parser->header(fgetcsv($stream, 0, ',', '"', ''), $group);
            $rows = [];
            while (($row = fgetcsv($stream, 0, ',', '"', '')) !== false) {
                $rows[] = $parser->normalize($row, $header);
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
}
