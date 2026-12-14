<?php

namespace Tests\Unit;

use App\Actions\AppBootstrapData;
use App\Models\User;
use App\Payments\ChapaGateway;
use Common\Billing\Subscription;
use Common\Core\Bootstrap\BaseBootstrapData;
use Illuminate\Database\Eloquent\Collection as EloquentCollection;
use Tests\TestCase;

class AppBootstrapDataTest extends TestCase
{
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
