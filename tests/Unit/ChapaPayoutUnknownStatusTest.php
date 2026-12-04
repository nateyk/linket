<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Payments\Chapa\Exceptions\ChapaTransferVerificationException;
use App\Storefront\ChapaPayoutService;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Services\ChapaPayoutReconciliation;
use App\Storefront\Services\StorefrontPayoutProcessingService;
use Mockery;
use Tests\Support\StorefrontPayoutTestCase;

final class ChapaPayoutUnknownStatusTest extends StorefrontPayoutTestCase
{
    public function testUnknownProviderStatusUsesBackoffAndNeverMutatesFunds(): void
    {
        $payout = $this->payout();
        $intent = $this->intent($payout);
        $provider = Mockery::mock(ChapaPayoutService::class);
        $provider->shouldNotReceive('createTransfer');
        $provider->shouldReceive('verifyTransfer')->twice()->andReturn([
            'status' => 'success',
            'data' => [
                'status' => 'unrecognized_status',
                'tx_ref' => $intent->merchant_reference,
                'amount' => '500.00',
                'currency' => 'ETB',
            ],
        ]);
        $ledger = Mockery::mock(CreatorLedgerService::class);
        $ledger->shouldNotReceive('disbursePayout');
        $ledger->shouldNotReceive('releasePayoutReservation');
        $processor = new StorefrontPayoutProcessingService(creatorLedger: $ledger, chapaPayoutService: $provider);

        try {
            $processor->verifyPayout($intent);
            $this->fail('Unknown provider status must remain unconfirmed.');
        } catch (ChapaTransferVerificationException $error) {
            $this->assertSame('unknown_provider_status', $error->errorCode);
        }

        $this->assertFalse(app(ChapaPayoutReconciliation::class)->run($intent, $processor));
        $this->assertSame(1, $intent->fresh()->verification_failures);
        $this->assertSame('processing', $payout->fresh()->status);
        $this->assertDatabaseHas('storefront_payout_verification_events', [
            'payout_intent_id' => $intent->id, 'source' => 'scheduler',
            'outcome' => 'unconfirmed', 'error_code' => 'unknown_provider_status',
        ]);
    }
}
