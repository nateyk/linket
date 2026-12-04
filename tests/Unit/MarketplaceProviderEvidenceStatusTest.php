<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\Services\MarketplaceProviderEvidence;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class MarketplaceProviderEvidenceStatusTest extends TestCase
{
    #[TestWith(['failed/cancelled'])]
    #[TestWith(['failed'])]
    public function testProviderTerminalFailureMatchesOnlyFailureEvidence(string $status): void
    {
        $evidence = $this->evidence($status);
        $subject = ['reference' => 'lk-po-evidence', 'amount_cents' => 100, 'currency' => 'ETB'];
        $this->assertSame('matched', $evidence->compare('chapa_payouts', [
            ...$subject, 'statuses' => ['failed', 'failed/cancelled'],
        ]));
        $this->assertSame('status_mismatch', $evidence->compare('chapa_payouts', [
            ...$subject, 'statuses' => ['success'],
        ]));
    }

    #[TestWith(['success/failed'])]
    #[TestWith(['failed/cancelled '])]
    #[TestWith(["failed/cancelled\n"])]
    public function testOtherSlashStatusesAndTrailingWhitespaceRemainInvalid(string $status): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->evidence($status);
    }

    private function evidence(string $status): MarketplaceProviderEvidence
    {
        $file = tempnam(sys_get_temp_dir(), 'chapa-evidence-');
        try {
            file_put_contents($file, json_encode([
                'schema_version' => 1,
                'scope' => 'complete_marketplace_history',
                'chapa_payments' => [],
                'chapa_refunds' => [],
                'chapa_payouts' => [[
                    'reference' => 'lk-po-evidence', 'amount_cents' => 100,
                    'currency' => 'ETB', 'status' => $status,
                ]],
            ], JSON_THROW_ON_ERROR));

            return MarketplaceProviderEvidence::fromPath($file);
        } finally {
            unlink($file);
        }
    }
}
