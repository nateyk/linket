<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Services\AdminPayoutMonitoring;
use App\Storefront\Services\ChapaPayoutAuditTrail;
use Tests\Support\StorefrontPayoutTestCase;

final class AdminPayoutMonitoringTest extends StorefrontPayoutTestCase
{
    public function testPendingTransfersEscalateOnAgeOrRepeatedFailures(): void
    {
        $this->freezeSecond();
        $intent = $this->intent($this->payout());
        $monitor = app(AdminPayoutMonitoring::class);
        $this->assertSame('pending', $monitor->health($intent));

        $intent->update(['verification_failures' => 3]);
        $this->assertSame('needs_review', $monitor->health($intent));
        $intent->update(['verification_failures' => 0, 'created_at' => now()->subHour()]);
        $this->assertSame('needs_review', $monitor->health($intent));
        $intent->update(['status' => StorefrontPayoutIntent::STATUS_REQUIRES_ACTION]);
        $this->assertSame('needs_review', $monitor->health($intent));
        $intent->update(['status' => StorefrontPayoutIntent::STATUS_SUCCESSFUL]);
        $this->assertSame('inactive', $monitor->health($intent));
    }

    public function testDetailReturnsOnlyBoundedSanitizedEventsForTheRequestedIntent(): void
    {
        $intent = $this->intent($this->payout());
        $intent->update(['verification_failures' => 3, 'next_verification_at' => now()->addHour()]);
        $audit = app(ChapaPayoutAuditTrail::class);
        for ($i = 0; $i < 22; $i++) {
            $audit->record($intent, 'scheduler', 'unconfirmed', ['error_code' => 'rate_limited', 'http_status' => 429]);
        }
        $detail = app(AdminPayoutMonitoring::class)->detail($intent);
        $this->assertSame('needs_review', $detail['health']);
        $this->assertSame(3, $detail['verification_failures']);
        $this->assertCount(20, $detail['events']);
        $this->assertStringEndsWith('Z', $detail['events']->first()->created_at);
        $this->assertSame('rate_limited', $detail['events']->first()->error_code);
        $this->assertSame(429, $detail['events']->first()->http_status);
        $this->assertGreaterThan($detail['events']->last()->id, $detail['events']->first()->id);
        $encoded = json_encode($detail, JSON_THROW_ON_ERROR);
        $this->assertStringNotContainsString('1000123456789', $encoded);
        $this->assertStringNotContainsString('merchant_key_fingerprint', $encoded);
        $this->assertStringNotContainsString('verification_data', $encoded);

        $intent->update(['status' => StorefrontPayoutIntent::STATUS_FAILED]);
        $this->assertNull(app(AdminPayoutMonitoring::class)->detail($intent)['next_verification_at']);
    }
}
