<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\ChapaPayoutService;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Services\StorefrontPayoutProcessingService;
use Mockery;
use Tests\Support\StorefrontPayoutTestCase;

final class StorefrontDelayedPayoutSettlementTest extends StorefrontPayoutTestCase
{
    public function testQueuedPendingAndProcessingCanSettleLaterWithoutResubmission(): void
    {
        $provider = Mockery::mock(ChapaPayoutService::class);
        $provider->shouldNotReceive('createTransfer');
        $provider->shouldReceive('verifyTransfer')->times(5)->andReturn(
            $this->verified('queued'),
            $this->verified('pending'),
            $this->verified('processing'),
            $this->verified('success'),
            $this->verified('success'),
        );
        $ledger = Mockery::mock(CreatorLedgerService::class);
        $ledger->shouldNotReceive('releasePayoutReservation');
        $ledger->shouldReceive('disbursePayout')->once();
        $payout = $this->payout();
        $intent = $this->intent($payout);
        $service = new StorefrontPayoutProcessingService(creatorLedger: $ledger, chapaPayoutService: $provider);

        foreach (['queued', 'pending', 'processing'] as $status) {
            $intent = $service->verifyPayout($intent);
            $this->assertSame(StorefrontPayoutIntent::STATUS_PROVIDER_PENDING, $intent->status);
            $this->assertSame($status, $intent->providerStatus());
            $this->assertSame('processing', $payout->fresh()->status);
            $this->assertNull($payout->fresh()->paid_at);
        }

        $intent = $service->verifyPayout($intent);
        $service->verifyPayout($intent);
        $this->assertSame('paid', $payout->fresh()->status);
        $this->assertSame(StorefrontPayoutIntent::STATUS_SUCCESSFUL, $intent->fresh()->status);
    }

    private function verified(string $status): array
    {
        return [
            'status' => 'success',
            'data' => [
                'status' => $status,
                'reference' => 'lk-po-TEST-REF-01',
                'amount' => '500.00',
                'currency' => 'ETB',
            ],
        ];
    }
}
