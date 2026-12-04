<?php

namespace App\Telegram\Support;

use App\Models\User;
use App\Conversations\Models\Conversation;

final class TelegramNotificationPreferences
{
    public const VERIFIED_SALES = 'verified_sales';
    public const SERVICE_INQUIRIES = 'service_inquiries';
    public const PRODUCT_MODERATION = 'product_moderation';
    public const PAYMENT_DISPUTES = 'payment_disputes';
    public const PRO_BILLING = 'pro_billing';

    private const CREATOR_OPT_IN = ['identity_verification', 'payout_accounts', 'withdrawals', 'support_updates'];

    private const ADMIN_OPT_IN = [
        'admin_product_reviews', 'admin_kyc_reviews', 'admin_payout_reviews',
        'admin_finance_incidents', 'admin_support', 'admin_operations',
    ];

    /** @return list<string> */
    public static function keys(): array
    {
        return array_keys(self::defaults());
    }

    /** @return array<string, bool> */
    public static function defaults(): array
    {
        return [
            self::VERIFIED_SALES => true,
            self::SERVICE_INQUIRIES => true,
            self::PRODUCT_MODERATION => true,
            self::PAYMENT_DISPUTES => true,
            self::PRO_BILLING => true,
            ...array_fill_keys([...self::CREATOR_OPT_IN, ...self::ADMIN_OPT_IN], false),
        ];
    }

    public static function allowed(User $user, string $key): bool
    {
        return in_array($key, self::keys(), true)
            && (!in_array($key, self::ADMIN_OPT_IN, true) || $user->can('admin.access'))
            && ($key !== 'admin_support' || $user->can('update', Conversation::class));
    }

    /**
     * @param  array<string, mixed>|null  $preferences
     * @return array<string, bool>
     */
    public static function normalize(?array $preferences): array
    {
        $normalized = self::defaults();

        foreach ($preferences ?? [] as $key => $enabled) {
            if (in_array($key, self::keys(), true) && is_bool($enabled)) {
                $normalized[$key] = $enabled;
            }
        }

        return $normalized;
    }

    /**
     * @param  array<string, mixed>|null  $preferences
     */
    public static function enabled(?array $preferences, string $key): bool
    {
        return self::normalize($preferences)[$key] ?? false;
    }
}
