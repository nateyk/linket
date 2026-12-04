<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\ChapaPayoutService;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Services\StorefrontPayoutProcessingService;
use Mockery;
use PHPUnit\Framework\Attributes\TestWith;
use RuntimeException;
use Tests\Support\StorefrontPayoutTestCase;

final class StorefrontPayoutStateGuardTest extends StorefrontPayoutTestCase
{
    public function testStalePreparedIntentCannotDispatchAfterCancellation(): void
    {
        $payout = $this->payout();
        $provider = Mockery::mock(ChapaPayoutService::class);
        $provider->shouldNotReceive('createTransfer');
        $service = new StorefrontPayoutProcessingService(chapaPayoutService: $provider);
        $intent = $service->prepareIntent($payout);
        $payout->update(['status' => 'cancelled']);

        $this->expectException(RuntimeException::class);
        try {
            $service->submitPayout($intent);
        } finally {
            $this->assertSame(StorefrontPayoutIntent::STATUS_PREPARED, $intent->fresh()->status);
            $this->assertSame(0, $intent->fresh()->attempts);
        }
    }

    #[TestWith(['success'])]
    #[TestWith(['failed'])]
    public function testSettlementWithChangedWithdrawalAmountDoesNotTouchFunds(string $status): void
    {
        $payout = $this->payout();
        $intent = $this->intent($payout);
        $payout->update(['amount_cents' => 50001]);
        $provider = Mockery::mock(ChapaPayoutService::class);
        $provider->shouldReceive('verifyTransfer')->once()->andReturn([
            'status' => 'success',
            'data' => [
                'status' => $status,
                'tx_ref' => $intent->merchant_reference,
                'amount' => '500.00',
                'currency' => 'ETB',
            ],
        ]);
        $ledger = Mockery::mock(CreatorLedgerService::class);
        $ledger->shouldNotReceive('disbursePayout');
        $ledger->shouldNotReceive('releasePayoutReservation');
        $service = new StorefrontPayoutProcessingService(creatorLedger: $ledger, chapaPayoutService: $provider);

        $this->expectExceptionMessage('Withdrawal amount or currency no longer matches');
        try {
            $service->verifyPayout($intent);
        } finally {
            $this->assertSame('processing', $payout->fresh()->status);
            $this->assertSame(StorefrontPayoutIntent::STATUS_PROVIDER_PENDING, $intent->fresh()->status);
        }
    }
}
