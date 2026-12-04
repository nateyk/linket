<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Payments\Chapa\ChapaMerchantProfiles;
use App\Payments\Chapa\LinketChapaManager;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\Services\ChapaPayoutMerchantContext;
use Common\Settings\Settings;
use Mockery;
use RuntimeException;
use Tests\Support\StorefrontPayoutTestCase;

final class ChapaPayoutMerchantContextTest extends StorefrontPayoutTestCase
{
    private const TEST_KEY = 'CHASECK_TEST-origin-fixture';
    private const LIVE_KEY = 'CHASECK-live-fixture';

    protected function setUp(): void
    {
        parent::setUp();
        (require database_path('migrations/2026_12_04_150000_bind_chapa_payout_merchant_context.php'))->up();
    }

    private function configureProfiles(string $testKey = self::TEST_KEY): void
    {
        $settings = Mockery::mock(Settings::class);
        $settings->shouldReceive('get')->with('billing.chapa.profile.test.secret_key', null)->andReturn($testKey);
        $settings->shouldReceive('get')->with('billing.chapa.profile.live.secret_key', null)->andReturn(self::LIVE_KEY);
        $this->app->instance(ChapaMerchantProfiles::class, new ChapaMerchantProfiles($settings));
        $manager = Mockery::mock(LinketChapaManager::class);
        $manager->shouldReceive('platformSecret')->andReturn(self::LIVE_KEY);
        $this->app->instance(LinketChapaManager::class, $manager);
    }

    private function bindTestIntent(): StorefrontPayoutIntent
    {
        $intent = $this->intent($this->payout());
        $intent->update(['status' => StorefrontPayoutIntent::STATUS_SUBMITTED]);
        app(ChapaPayoutMerchantContext::class)->bindForDispatch($intent, self::TEST_KEY);

        return $intent->fresh();
    }

    public function testVerificationUsesOriginalTestCredentialEvenWhenLiveIsActive(): void
    {
        $this->configureProfiles();
        $intent = $this->bindTestIntent();
        $context = app(ChapaPayoutMerchantContext::class);

        $this->assertSame('test', $intent->merchant_mode);
        $this->assertSame(hash('sha256', self::TEST_KEY), $intent->merchant_key_fingerprint);
        $this->assertArrayNotHasKey('merchant_key_fingerprint', $intent->toArray());
        $this->assertSame(self::TEST_KEY, $context->verificationSecret($intent));
        $this->assertFalse($context->matchesActiveMerchant($intent));
    }

    public function testRotatedCredentialRequiresManualReview(): void
    {
        $this->configureProfiles('CHASECK_TEST-rotated-fixture');
        $intent = $this->bindTestIntent();

        $this->expectExceptionMessage('Original payout merchant credential is unavailable');
        app(ChapaPayoutMerchantContext::class)->verificationSecret($intent);
    }

    public function testBoundIntentCannotBeRebound(): void
    {
        $intent = $this->bindTestIntent();
        $this->expectException(RuntimeException::class);
        app(ChapaPayoutMerchantContext::class)->bindForDispatch($intent, self::LIVE_KEY);
    }

    public function testLegacyIntentRetainsExistingLookupBehavior(): void
    {
        $this->configureProfiles();
        $intent = $this->intent($this->payout());
        $context = app(ChapaPayoutMerchantContext::class);

        $this->assertSame(self::LIVE_KEY, $context->verificationSecret($intent));
        $this->assertTrue($context->matchesActiveMerchant($intent));
        $this->assertNull($intent->fresh()->merchant_mode);
    }
}
