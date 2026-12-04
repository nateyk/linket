<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Payments\Chapa\Exceptions\ChapaTransferVerificationException;
use App\Storefront\ChapaPayoutService;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Services\ChapaPayoutReconciliation;
use App\Storefront\Services\StorefrontPayoutProcessingService;
use Illuminate\Support\Facades\DB;
use Mockery;
use Tests\Support\StorefrontPayoutTestCase;

final class ChapaPayoutReconciliationRetryTest extends StorefrontPayoutTestCase
{
    public function testRateLimitBackoffPreservesFundsAndRetriesVerificationOnly(): void
    {
        $this->freezeSecond();
        $payout = $this->payout();
        $intent = $this->intent($payout);
        $provider = Mockery::mock(ChapaPayoutService::class);
        $provider->shouldNotReceive('createTransfer');
        $provider->shouldReceive('verifyTransfer')->once()->andThrow(
            new ChapaTransferVerificationException('rate_limited', 429, 1800),
        );
        $provider->shouldReceive('verifyTransfer')->once()->andReturn([
            'status' => 'success',
            'data' => [
                'status' => 'pending',
                'tx_ref' => $intent->merchant_reference,
            ],
        ]);
        $ledger = Mockery::mock(CreatorLedgerService::class);
        $ledger->shouldNotReceive('releasePayoutReservation');
        $ledger->shouldNotReceive('disbursePayout');
        $processor = new StorefrontPayoutProcessingService(creatorLedger: $ledger, chapaPayoutService: $provider);
        $runner = app(ChapaPayoutReconciliation::class);

        $this->assertFalse($runner->run($intent, $processor));
        $this->assertSame(1, $intent->fresh()->verification_failures);
        $this->assertTrue($intent->fresh()->next_verification_at->equalTo(now()->addMinutes(30)));
        $this->assertFalse($runner->run($intent, $processor));
        $this->assertDatabaseHas('storefront_payout_verification_events', [
            'payout_intent_id' => $intent->id, 'source' => 'scheduler',
            'outcome' => 'unconfirmed', 'http_status' => 429, 'error_code' => 'rate_limited',
        ]);
        $this->travel(31)->minutes();
        $this->assertFalse($runner->run($intent, $processor));
        $this->assertSame(0, $intent->fresh()->verification_failures);
        $this->assertSame(StorefrontPayoutIntent::STATUS_PROVIDER_PENDING, $intent->fresh()->status);
        $this->assertSame('processing', $payout->fresh()->status);
    }

    public function testTerminalSettlementAuditIsWrittenExactlyOnce(): void
    {
        $payout = $this->payout();
        $intent = $this->intent($payout);
        $provider = Mockery::mock(ChapaPayoutService::class);
        $provider->shouldReceive('verifyTransfer')->twice()->andReturn([
            'status' => 'success',
            'data' => [
                'status' => 'success',
                'tx_ref' => $intent->merchant_reference,
                'amount' => '500.00',
                'currency' => 'ETB',
                'charge' => '0.00',
            ],
        ]);
        $ledger = Mockery::mock(CreatorLedgerService::class);
        $ledger->shouldReceive('disbursePayout')->once();
        $ledger->shouldNotReceive('releasePayoutReservation');
        $processor = new StorefrontPayoutProcessingService(creatorLedger: $ledger, chapaPayoutService: $provider);
        $processor->verifyPayout($intent);
        $processor->verifyPayout($intent->fresh());

        $this->assertSame(1, DB::table('storefront_payout_verification_events')
            ->where('payout_intent_id', $intent->id)->where('source', 'settlement')->where('outcome', 'paid')->count());
        $this->assertSame('paid', $payout->fresh()->status);
        $this->assertDatabaseHas('storefront_payout_verification_events', [
            'payout_intent_id' => $intent->id, 'source' => 'settlement', 'outcome' => 'paid',
            'approved_amount_cents' => 50000, 'provider_amount_cents' => 50000,
            'provider_charge_cents' => 0, 'currency' => 'ETB',
        ]);
    }
}
