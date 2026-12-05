<?php

namespace Tests\Unit;

use App\Actions\AppBootstrapData;
use App\Payments\ChapaGateway;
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
}
