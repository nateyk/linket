<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\Services\MarketplaceProviderEvidence;
use App\Storefront\Services\PayoutFeeEvidence;
use InvalidArgumentException;
use PHPUnit\Framework\Attributes\TestWith;
use PHPUnit\Framework\TestCase;

final class PayoutFeeEvidenceTest extends TestCase
{
    private const SPLIT = ['net_amount_cents' => 98, 'charge_cents' => 2];

    #[TestWith([['net_amount_cents' => 98, 'charge_cents' => 2], 'matched'])]
    #[TestWith([['net_amount_cents' => 97, 'charge_cents' => 3], 'fee_breakdown_mismatch'])]
    #[TestWith([[], 'fee_breakdown_missing'])]
    public function testGrossMatchingAloneCannotHideIncorrectOrMissingDeduction(array $split, string $expected): void
    {
        $evidence = $this->evidence($split);
        $subject = ['reference' => 'lk-po-synthetic', 'amount_cents' => 100, 'currency' => 'ETB',
            'statuses' => ['success'], 'fee_breakdown' => self::SPLIT];
        $this->assertSame($expected, $evidence->compare('chapa_payouts', $subject));
    }

    public function testProviderBreakdownWithoutLocalVerifiedEvidenceIsNotAccepted(): void
    {
        $this->assertSame('fee_breakdown_unverified', $this->evidence(self::SPLIT)->compare('chapa_payouts', [
            'reference' => 'lk-po-synthetic', 'amount_cents' => 100, 'currency' => 'ETB', 'statuses' => ['success'],
        ]));
    }

    #[TestWith([['net_amount_cents' => 98]])]
    #[TestWith([['net_amount_cents' => 98, 'charge_cents' => 1]])]
    #[TestWith([['net_amount_cents' => 101, 'charge_cents' => -1]])]
    #[TestWith([['net_amount_cents' => '98', 'charge_cents' => 2]])]
    public function testInvalidEvidenceCannotBeNormalized(array $split): void
    {
        $this->expectException(InvalidArgumentException::class);
        $this->evidence($split);
    }

    public function testPayoutFeeFieldsCannotAppearInPaymentEvidence(): void
    {
        $this->expectException(InvalidArgumentException::class);
        PayoutFeeEvidence::normalize(self::SPLIT, 100, 'chapa_payments');
    }

    private function evidence(array $split): MarketplaceProviderEvidence
    {
        $file = tempnam(sys_get_temp_dir(), 'payout-fees-');
        try {
            file_put_contents($file, json_encode([
                'schema_version' => 1, 'scope' => 'complete_marketplace_history',
                'chapa_payments' => [], 'chapa_refunds' => [],
                'chapa_payouts' => [['reference' => 'lk-po-synthetic', 'amount_cents' => 100,
                    'currency' => 'ETB', 'status' => 'success', ...$split]],
            ], JSON_THROW_ON_ERROR));

            return MarketplaceProviderEvidence::fromPath($file);
        } finally {
            unlink($file);
        }
    }
}
