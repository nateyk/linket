<?php

namespace App\TelegramAccess;

use Illuminate\Database\Eloquent\Builder;

final class TelegramOfferVisibility
{
    public static function enabled(): bool
    {
        return config('telegram-access.public_listing_enabled') && config('telegram-access.commerce_enabled')
            && config('telegram-access.ui_enabled') && config('telegram-access.membership_enabled')
            && config('telegram-access.webhook_enabled') && config('telegram-access.recovery_enabled');
    }

    public static function append(Builder $query): void
    {
        if (!self::enabled()) {
            return;
        }

        $query->orWhere(fn (Builder $access) => $access
            ->where('digital_products.type', TelegramAccessGrantService::PRODUCT_TYPE)
            ->where('digital_products.price_cents', '>=', 100)->whereIn('digital_products.currency', ['ETB', 'etb'])
            ->whereExists(fn ($offer) => $offer->selectRaw('1')->from('telegram_access_offers as offer')
                ->join('telegram_access_chats as chat', 'chat.id', '=', 'offer.telegram_access_chat_id')
                ->whereColumn('offer.digital_product_id', 'digital_products.id')
                ->whereIn('offer.duration_days', [0, 7, 30, 90, 365])
                ->whereColumn('chat.workspace_id', 'digital_products.workspace_id')
                ->whereIn('chat.chat_type', ['supergroup', 'channel'])
                ->whereNotNull('chat.verified_at')->whereNull('chat.disconnected_at')
                ->whereNotNull('chat.telegram_owner_user_id')));
    }
}
