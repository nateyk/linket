<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\Services\MarketplaceProviderEvidence;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class MarketplaceProviderCsvEvidenceTest extends TestCase
{
    private string $directory;
    private const HEADER = "reference,amount_major,currency,status\n";

    protected function setUp(): void
    {
        parent::setUp();
        $this->directory = sys_get_temp_dir().'/linket-evidence-'.bin2hex(random_bytes(12));
        mkdir($this->directory, 0700);
        foreach (['payments', 'refunds', 'payouts'] as $group) {
            $this->write($group, self::HEADER);
        }
    }

    protected function tearDown(): void
    {
        foreach (glob($this->directory.'/*.csv') as $path) {
            unlink($path);
        }
        rmdir($this->directory);
        parent::tearDown();
    }

    public function testAllThreeGroupsUseExactCentsAndExistingStatusMatching(): void
    {
        $this->write('payments', "\xEF\xBB\xBF".self::HEADER."pay-1,100.25,ETB,SUCCESS\n");
        $this->write('refunds', self::HEADER."refund-1,0.01,ETB,completed\n");
        $this->write('payouts', self::HEADER."payout-1,1.00,ETB,Failed/Cancelled\n");
        $evidence = MarketplaceProviderEvidence::fromCsvDirectory($this->directory);

        foreach ([
            ['chapa_payments', 'pay-1', 10025, 'success'],
            ['chapa_refunds', 'refund-1', 1, 'completed'],
            ['chapa_payouts', 'payout-1', 100, 'failed/cancelled'],
        ] as [$group, $reference, $amount, $status]) {
            $this->assertSame('matched', $evidence->compare($group, [
                'reference' => $reference, 'amount_cents' => $amount,
                'currency' => 'ETB', 'statuses' => [$status],
            ]));
        }
        $this->assertSame(['chapa_payments' => 0, 'chapa_refunds' => 0, 'chapa_payouts' => 0], $evidence->unmatchedCounts());
    }

    #[TestWith(["payout-1,1.001,ETB,success\n"])]
    #[TestWith(["payout-1,1e2,ETB,success\n"])]
    #[TestWith(["payout-1,-1,ETB,success\n"])]
    #[TestWith(["payout-1,1,USD,success\n"])]
    #[TestWith([" payout-1,1,ETB,success\n"])]
    #[TestWith(["payout-1,1,ETB,success/failed\n"])]
    #[TestWith(["payout-1,1,ETB\n"])]
    #[TestWith(["payout-1,1,ETB,success\npayout-1,1,ETB,success\n"])]
    public function testInvalidRowsAndDuplicateReferencesFailClosed(string $rows): void
    {
        $this->write('payouts', self::HEADER.$rows);
        $this->expectException(InvalidArgumentException::class);
        MarketplaceProviderEvidence::fromCsvDirectory($this->directory);
    }

    public function testPayoutCsvSupportsExplicitGrossNetAndChargeColumns(): void
    {
        $this->write('payouts', "reference,amount_major,currency,status,net_amount_major,charge_major\n"
            ."payout-1,1.00,ETB,success,0.98,0.02\npayout-2,1.00,ETB,pending,,\n");
        $evidence = MarketplaceProviderEvidence::fromCsvDirectory($this->directory);
        $this->assertSame('matched', $evidence->compare('chapa_payouts', [
            'reference' => 'payout-1', 'amount_cents' => 100, 'currency' => 'ETB',
            'statuses' => ['success'], 'fee_breakdown' => ['net_amount_cents' => 98, 'charge_cents' => 2],
        ]));
        $this->assertSame('matched', $evidence->compare('chapa_payouts', [
            'reference' => 'payout-2', 'amount_cents' => 100, 'currency' => 'ETB', 'statuses' => ['pending'],
        ]));
    }

    public function testIncompletePayoutCsvFeeColumnsAreRejected(): void
    {
        $this->write('payouts', "reference,amount_major,currency,status,net_amount_major,charge_major\n"
            ."payout-1,1.00,ETB,success,0.98,\n");
        $this->expectException(InvalidArgumentException::class);
        MarketplaceProviderEvidence::fromCsvDirectory($this->directory);
    }

    public function testMissingFileCannotBeTreatedAsEmptyHistory(): void
    {
        unlink($this->directory.'/refunds.csv');
        $this->expectException(InvalidArgumentException::class);
        MarketplaceProviderEvidence::fromCsvDirectory($this->directory);
    }

    public function testHeaderOnlyFilesRepresentExplicitEmptyLists(): void
    {
        $evidence = MarketplaceProviderEvidence::fromCsvDirectory($this->directory);
        $this->assertSame(['chapa_payments' => 0, 'chapa_refunds' => 0, 'chapa_payouts' => 0], $evidence->unmatchedCounts());
    }

    public function testUnexpectedHeaderIsRejectedInsteadOfGuessingColumnMapping(): void
    {
        $this->write('payments', "tx_ref,amount,currency,status\n");
        $this->expectException(InvalidArgumentException::class);
        MarketplaceProviderEvidence::fromCsvDirectory($this->directory);
    }

    public function testEmptyFileHasNoValidHeader(): void
    {
        $this->write('payments', '');
        $this->expectException(InvalidArgumentException::class);
        MarketplaceProviderEvidence::fromCsvDirectory($this->directory);
    }

    public function testMissingDirectoryIsRejected(): void
    {
        $this->expectException(InvalidArgumentException::class);
        MarketplaceProviderEvidence::fromCsvDirectory($this->directory.'/missing');
    }

    public function testOversizedExportIsRejected(): void
    {
        $stream = fopen($this->directory.'/payments.csv', 'wb');
        ftruncate($stream, 5 * 1024 * 1024 + 1);
        fclose($stream);
        $this->expectException(InvalidArgumentException::class);
        MarketplaceProviderEvidence::fromCsvDirectory($this->directory);
    }

    private function write(string $group, string $content): void
    {
        file_put_contents($this->directory.'/'.$group.'.csv', $content);
    }
}
