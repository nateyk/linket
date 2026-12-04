<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\Models\DigitalProductPayoutRequestActivity;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Services\PayoutLifecyclePresentation;
use App\Storefront\Services\PayoutSettlementAmounts;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class PayoutLifecyclePresentationTest extends TestCase
{
    public function testPaidPayoutShowsPersistedSettlementAndRedactsHistoricalSubmissionNote(): void
    {
        $payout = $this->paidPayout();
        $activity = new DigitalProductPayoutRequestActivity([
            'id' => 1, 'action' => 'chapa_transfer_submitted',
            'note' => 'private reference; status: provider_pending', 'created_at' => now()->subMinute(),
        ]);
        $activity->setRelation('actor', null);
        $payout->setRelation('activities', collect([$activity]));
        $presentation = new PayoutLifecyclePresentation();

        $this->assertSame(['net_amount_cents' => 98, 'charge_cents' => 2], $presentation->settlement($payout));
        $timeline = $presentation->activities($payout, false);
        $this->assertSame(['chapa_transfer_submitted', 'paid'], array_column($timeline, 'action'));
        $this->assertNull($timeline[0]['note']);
        $this->assertSame('terminal-paid', $timeline[1]['id']);
        $this->assertEquals($payout->paid_at, $timeline[1]['created_at']);
        $this->assertNull($timeline[1]['actor']);
        $this->assertNull($presentation->activities($payout, true)[0]['note']);
        $this->assertCount(1, $payout->activities);
    }

    #[TestWith(['paid', 'paid_at'])]
    #[TestWith(['rejected', 'rejected_at'])]
    #[TestWith(['cancelled', 'cancelled_at'])]
    public function testTerminalActivityDoesNotDuplicateExistingEvent(string $status, string $timestamp): void
    {
        $payout = new PayoutRequest(['status' => $status, $timestamp => now()]);
        $activity = new DigitalProductPayoutRequestActivity([
            'id' => 2, 'action' => $status, 'note' => 'internal note', 'created_at' => now(),
        ]);
        $activity->setRelation('actor', null);
        $payout->setRelation('activities', collect([$activity]));
        $presentation = new PayoutLifecyclePresentation();
        $this->assertCount(1, $presentation->activities($payout, true));
        $this->assertSame('internal note', $presentation->activities($payout, true)[0]['note']);
        $this->assertNull($presentation->activities($payout, false)[0]['note']);
    }

    public function testPendingDoesNotInventTerminalActivityOrAmounts(): void
    {
        $payout = $this->paidPayout();
        $payout->status = 'processing';
        $payout->setRelation('activities', collect());
        $presentation = new PayoutLifecyclePresentation();
        $this->assertSame([], $presentation->activities($payout, false));
        $this->assertNull($presentation->settlement($payout));
        $payout->status = 'paid';
        $payout->unsetRelation('latestPayoutIntent');
        $this->assertNull($presentation->settlement($payout));
        $payout->setRelation('latestPayoutIntent', null);
        $this->assertNull($presentation->settlement($payout));
    }

    #[TestWith(['success', 'ETB', '0.98', null])]
    #[TestWith(['success', 'ETB', '1.00', '0.02'])]
    #[TestWith(['success', 'ETB', '0.97', '0.02'])]
    #[TestWith(['pending', 'ETB', '0.98', '0.02'])]
    #[TestWith(['success', 'USD', '0.98', '0.02'])]
    public function testUnprovenOrAmbiguousDeductionsAreNotDisplayed(string $status, string $currency, string $net, ?string $fee): void
    {
        $intent = $this->paidPayout()->latestPayoutIntent;
        $intent->verification_data = ['status' => 'success', 'data' => [
            'status' => $status, 'currency' => $currency, 'amount' => $net, 'charge' => $fee,
        ]];
        $this->assertNull(PayoutSettlementAmounts::fromIntent($intent));
    }

    public function testMissingOrMalformedVerificationCannotProveFeeAmounts(): void
    {
        $intent = $this->paidPayout()->latestPayoutIntent;
        $intent->verification_data = ['status' => 'success', 'data' => []];
        $this->assertNull(PayoutSettlementAmounts::fromIntent($intent));
        $intent->verified_at = null;
        $this->assertNull(PayoutSettlementAmounts::fromIntent($intent));
        $this->assertNull(PayoutSettlementAmounts::fromIntent(null));
    }

    private function paidPayout(): PayoutRequest
    {
        $payout = new PayoutRequest(['amount_cents' => 100, 'currency' => 'ETB', 'status' => 'paid', 'paid_at' => now()]);
        $payout->setRelation('latestPayoutIntent', new StorefrontPayoutIntent([
            'amount_cents' => 100, 'currency' => 'ETB', 'status' => 'successful', 'verified_at' => now(),
            'verification_data' => ['status' => 'success', 'data' => [
                'status' => 'success', 'currency' => 'ETB', 'amount' => '0.98', 'charge' => '0.02',
            ]],
        ]));

        return $payout;
    }
}
