<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Payments\Chapa\Exceptions\ChapaBankCatalogException;
use App\Payments\Chapa\LinketChapaManager;
use App\Storefront\ChapaPayoutService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class ChapaV1BankCatalogCacheTest extends TestCase
{
    public function testChangingMerchantCredentialsDoesNotReuseAnotherBanksCatalog(): void
    {
        Cache::flush();
        Http::fakeSequence()
            ->push([
                'status' => 'success',
                'data' => [['id' => 10, 'slug' => 'telebirr', 'currency' => 'ETB']],
            ])
            ->push([
                'status' => 'success',
                'data' => [['id' => 20, 'slug' => 'mpesa', 'currency' => 'ETB']],
            ]);

        $secret = 'CHASECK_TEST-cache-merchant-one';
        $manager = $this->createMock(LinketChapaManager::class);
        $manager->method('platformSecret')->willReturnCallback(
            static function () use (&$secret): string {
                return $secret;
            },
        );
        $this->app->instance(LinketChapaManager::class, $manager);

        $service = app(ChapaPayoutService::class);
        $this->assertSame('telebirr', $service->getBanks()[0]['slug']);

        $secret = 'CHASECK_TEST-cache-merchant-two';
        $this->assertSame('mpesa', $service->getBanks()[0]['slug']);

        $secret = 'CHASECK_TEST-cache-merchant-one';
        $this->assertSame('telebirr', $service->getBanks()[0]['slug']);
        Http::assertSentCount(2);
        $this->assertNull(Cache::get('chapa:v1:transfer-banks'));
    }

    public function testCatalogRefreshesWithinTwoMinutes(): void
    {
        Cache::flush();
        Http::fakeSequence()
            ->push(['status' => 'success', 'data' => [['id' => 10, 'slug' => 'telebirr']]])
            ->push(['status' => 'success', 'data' => [['id' => 20, 'slug' => 'cbebirr']]]);
        $manager = $this->createMock(LinketChapaManager::class);
        $manager->method('platformSecret')->willReturn('CHASECK_TEST-availability-refresh');
        $this->app->instance(LinketChapaManager::class, $manager);
        $service = app(ChapaPayoutService::class);

        $this->assertSame('telebirr', $service->getBanks()[0]['slug']);
        $this->travel(119)->seconds();
        $this->assertSame('telebirr', $service->getBanks()[0]['slug']);
        $this->travel(2)->seconds();
        $this->assertSame('cbebirr', $service->getBanks()[0]['slug']);
        Http::assertSentCount(2);
    }

    public function testMissingSecretDoesNotReturnAnotherMerchantsCachedCatalog(): void
    {
        $manager = $this->createMock(LinketChapaManager::class);
        $manager->method('platformSecret')->willReturn('');
        $this->app->instance(LinketChapaManager::class, $manager);
        Http::fake();

        $this->expectExceptionMessage('Chapa secret is not configured');
        try {
            app(ChapaPayoutService::class)->getBanks();
        } finally {
            Http::assertNothingSent();
        }
    }

    public function testDeniedCatalogIsNotReusedOrRepeatedAndRecoversAfterCooldown(): void
    {
        Cache::flush();
        Log::spy();
        Http::fakeSequence()
            ->push(['message' => 'provider-private-response'], 403)
            ->push(['status' => 'success', 'data' => [['id' => 20, 'slug' => 'mpesa']]])
            ->push(['status' => 'success', 'data' => [['id' => 10, 'slug' => 'telebirr']]]);

        $secret = 'CHASECK_TEST-denied-merchant';
        $manager = $this->createMock(LinketChapaManager::class);
        $manager->method('platformSecret')->willReturnCallback(static function () use (&$secret): string {
            return $secret;
        });
        $this->app->instance(LinketChapaManager::class, $manager);

        $service = app(ChapaPayoutService::class);
        $this->assertCatalogFailure($service, 'access_denied', 403);
        $this->assertCatalogFailure($service, 'cooldown');
        Http::assertSentCount(1);

        $secret = 'CHASECK_TEST-independent-merchant';
        $this->assertSame('mpesa', $service->getBanks()[0]['slug']);
        $secret = 'CHASECK_TEST-denied-merchant';
        $this->assertCatalogFailure($service, 'cooldown');
        Http::assertSentCount(2);

        $this->travel(31)->seconds();
        $this->assertSame('telebirr', $service->getBanks()[0]['slug']);
        $this->assertSame('telebirr', $service->getBanks()[0]['slug']);
        Http::assertSentCount(3);
        Log::shouldHaveReceived('warning')->once()->with(
            'Chapa bank catalog temporarily unavailable.',
            ['reason' => 'access_denied', 'http_status' => 403, 'cooldown_seconds' => 30],
        );
    }

    public function testRateLimitCooldownIsBoundedAndInvalidDataNeverBecomesACatalog(): void
    {
        Cache::flush();
        Http::fakeSequence()
            ->push([], 429, ['Retry-After' => '3600'])
            ->push(['status' => 'success', 'data' => 'not-a-list'])
            ->push(['status' => 'success', 'data' => [['id' => 10, 'slug' => 'telebirr']]]);

        $manager = $this->createMock(LinketChapaManager::class);
        $manager->method('platformSecret')->willReturn('CHASECK_TEST-rate-limit');
        $this->app->instance(LinketChapaManager::class, $manager);

        $service = app(ChapaPayoutService::class);
        $this->assertCatalogFailure($service, 'rate_limited', 429);
        $this->travel(299)->seconds();
        $this->assertCatalogFailure($service, 'cooldown');
        Http::assertSentCount(1);

        $this->travel(2)->seconds();
        $this->assertCatalogFailure($service, 'invalid_response', 200);
        $this->assertCatalogFailure($service, 'cooldown');
        Http::assertSentCount(2);

        $this->travel(31)->seconds();
        $this->assertSame('telebirr', $service->getBanks()[0]['slug']);
        Http::assertSentCount(3);
    }

    private function assertCatalogFailure(ChapaPayoutService $service, string $reason, ?int $httpStatus = null): void
    {
        try {
            $service->getBanks();
            $this->fail('A failed provider read must not return bank options.');
        } catch (ChapaBankCatalogException $exception) {
            $this->assertSame($reason, $exception->reason);
            $this->assertSame($httpStatus, $exception->httpStatus);
            $this->assertSame('Unable to retrieve Chapa payout destinations.', $exception->getMessage());
        }
    }
}
