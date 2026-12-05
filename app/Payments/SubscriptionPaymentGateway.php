<?php

namespace App\Payments;

final class SubscriptionPaymentGateway
{
    public const KEY = 'billing.subscription_gateway';

    public const PAYMENTS_ENABLED = 'billing.chapa.subscriptions_enabled';

    public static function paymentsEnabled(): bool
    {
        return (bool) settings()->get(self::PAYMENTS_ENABLED, true);
    }

    public static function current(): string
    {
        return 'chapa';
    }
}
