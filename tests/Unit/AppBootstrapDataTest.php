<?php

namespace Tests\Unit;

use App\Actions\AppBootstrapData;
use App\Models\User;
use App\Payments\ChapaGateway;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Common\Core\Bootstrap\BaseBootstrapData;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AppBootstrapDataTest extends TestCase
{
    use RefreshDatabase;
    public function testCheckoutReadinessMatchesTheGatewayWithoutExposingCredentials(): void
    {
        foreach ([true, false] as $available) {
            $gateway = $this->createMock(ChapaGateway::class);
            $gateway->method('isEnabled')->willReturn($available);
            $this->app->instance(ChapaGateway::class, $gateway);

            $data = app(AppBootstrapData::class)->init();
            $this->assertSame($available, $data->get('settings.billing.chapa.checkout_available'));
        }
    }

    public function testBrowserTelemetryUsesTheConfiguredSentryEnvironmentAndRelease(): void
    {
        $release = str_repeat('b', 40);
        config(['sentry.environment' => 'qa', 'sentry.release' => $release]);

        $data = app(AppBootstrapData::class)->init();
        $this->assertSame('qa', $data->get('sentry_environment'));
        $this->assertSame($release, $data->get('sentry_release'));

        config(['sentry.environment' => null]);
        $data = app(AppBootstrapData::class)->init();
        $this->assertSame(app()->environment(), $data->get('sentry_environment'));
    }

    public function testAuthenticatedUsersEnterThroughTheDashboardIndex(): void
    {
        $bootstrapData = new class extends AppBootstrapData
        {
            public function authRedirectUri(): string
            {
                return $this->getAuthRedirectUri();
            }
        };

        $this->assertSame('/dashboard', $bootstrapData->authRedirectUri());
    }

    public function testBootstrapLoadsCurrentSubscriptionWhenRelationWasNotPreloaded(): void
    {
        $user = User::factory()->create();
        $product = Product::query()->create([
            'uuid' => (string) Str::uuid(),
            'name' => 'Test Pro',
            'free' => false,
            'active' => true,
            'storefront_benefits' => [],
        ]);
        $price = Price::query()->create([
            'product_id' => $product->id,
            'amount' => 299,
            'currency' => 'ETB',
            'interval' => 'month',
            'interval_count' => 1,
            'default' => true,
        ]);
        $subscription = Subscription::create([
            'product_id' => $product->id,
            'price_id' => $price->id,
            'user_id' => $user->id,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'renews_at' => now()->addMonth(),
        ]);

        $this->assertFalse($user->relationLoaded('subscriptions'));

        $bootstrapData = new BaseBootstrapData();
        $bootstrapData->set('user', $user);

        $payload = json_decode(
            json_encode($bootstrapData->get(), JSON_THROW_ON_ERROR),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );

        $this->assertSame($subscription->id, $payload['user']['subscription']['id']);
        $this->assertTrue($payload['user']['subscription']['valid']);
        $this->assertSame(
            $subscription->renews_at->toISOString(),
            $payload['user']['subscription']['renews_at'],
        );
    }

    public function testBootstrapSerializesTheCurrentValidSubscriptionForClientAuthState(): void
    {
        $expired = new Subscription([
            'id' => 101,
            'price_id' => 501,
            'product_id' => 201,
            'user_id' => 1,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'ends_at' => now()->subDay(),
        ]);
        $active = new Subscription([
            'id' => 102,
            'price_id' => 502,
            'product_id' => 202,
            'user_id' => 1,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'renews_at' => now()->addMonth(),
        ]);

        $user = new User();
        $user->setRelation('subscriptions', new EloquentCollection([$expired, $active]));

        $bootstrapData = new BaseBootstrapData();
        $bootstrapData->set('user', $user);

        $payload = json_decode(
            $bootstrapData->getEncoded(),
            true,
            512,
            JSON_THROW_ON_ERROR,
        );

        $this->assertSame($active->id, $payload['user']['subscription']['id']);
        $this->assertTrue($payload['user']['subscription']['valid']);
        $this->assertSame(
            $active->renews_at->toISOString(),
            $payload['user']['subscription']['renews_at'],
        );
    }
}
