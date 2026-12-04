<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Services\ChapaV1TransferVerificationGuard;
use PHPUnit\Framework\Attributes\TestWith;
use RuntimeException;
use Tests\TestCase;

final class ChapaPayoutChargeEvidenceTest extends TestCase
{
    #[TestWith(['-0.01'])]
    #[TestWith(['0.001'])]
    #[TestWith(['not-a-fee'])]
    #[TestWith([true])]
    public function testMalformedChargeCannotAuthorizeSettlement(mixed $charge): void
    {
        $intent = new StorefrontPayoutIntent([
            'merchant_reference' => 'lk-po-fee-check',
            'amount_cents' => 100,
            'currency' => 'ETB',
        ]);

        $this->expectException(RuntimeException::class);
        $this->expectExceptionMessage('invalid transfer charge');
        app(ChapaV1TransferVerificationGuard::class)->status($intent, [
            'status' => 'success',
            'data' => [
                'status' => 'success',
                'tx_ref' => 'lk-po-fee-check',
                'amount' => '1.00',
                'currency' => 'ETB',
                'charge' => $charge,
            ],
        ]);
    }
}
