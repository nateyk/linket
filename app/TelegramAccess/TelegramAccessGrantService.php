<?php

namespace App\TelegramAccess;

use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\TelegramAccess\Models\TelegramAccessGrant;
use Carbon\CarbonImmutable;
use DomainException;
use Illuminate\Support\Facades\DB;

/**
 * Internal purchase lifecycle foundation. No HTTP route or Telegram request
 * is registered until checkout, bot authorization and membership QA exist.
 */
final class TelegramAccessGrantService
{
    public const PRODUCT_TYPE = 'telegram_access';

    public function snapshotForOrder(int $orderId): TelegramAccessGrant
    {
        return DB::transaction(function () use ($orderId): TelegramAccessGrant {
            $order = StorefrontOrder::query()->lockForUpdate()->findOrFail($orderId);
            $existing = TelegramAccessGrant::query()->where('storefront_order_id', $orderId)->first();
            if ($existing) {
                return $existing;
            }

            if (!$order->isPending() || $order->gross_amount_cents <= 0) {
                throw new DomainException('Telegram access terms must be captured before payment.');
            }

            $product = DigitalProduct::query()->lockForUpdate()->findOrFail($order->digital_product_id);
            if ($product->type !== self::PRODUCT_TYPE || !$product->isApproved()
                || (int) $product->user_id !== (int) $order->creator_id) {
                throw new DomainException('The order is not for a published Telegram access offer.');
            }

            $offer = DB::table('telegram_access_offers')
                ->where('digital_product_id', $product->id)->lockForUpdate()->first();
            $chat = $offer ? DB::table('telegram_access_chats')
                ->where('id', $offer->telegram_access_chat_id)->lockForUpdate()->first() : null;

            if (!$chat || (int) $chat->workspace_id !== (int) $product->workspace_id
                || $chat->verified_at === null || $chat->disconnected_at !== null
                || !in_array($chat->chat_type, ['group', 'supergroup', 'channel'], true)
                || (int) $chat->telegram_chat_id >= 0
                || AccessTerm::tryFrom((int) $offer->duration_days) === null) {
                throw new DomainException('The Telegram access offer is not connected and verified.');
            }

            return TelegramAccessGrant::query()->create([
                'storefront_order_id' => $order->id,
                'telegram_access_chat_id' => $chat->id,
                'duration_days' => $offer->duration_days,
            ]);
        }, 3);
    }

    public function activateForOrder(int $orderId): TelegramAccessGrant
    {
        return DB::transaction(function () use ($orderId): TelegramAccessGrant {
            $order = StorefrontOrder::query()->lockForUpdate()->findOrFail($orderId);
            $grant = TelegramAccessGrant::query()->where('storefront_order_id', $orderId)
                ->lockForUpdate()->firstOrFail();

            if (!$order->isPaid() || !$order->paid_at || $order->gross_amount_cents <= 0) {
                throw new DomainException('Only verified paid orders can activate Telegram access.');
            }

            if ($grant->starts_at !== null || $grant->revoked_at !== null) {
                return $grant;
            }

            $start = CarbonImmutable::instance($order->paid_at)->utc();
            $grant->update([
                'starts_at' => $start,
                'expires_at' => AccessTerm::from($grant->duration_days)->expiresFrom($start),
            ]);

            return $grant->refresh();
        }, 3);
    }

    public function revokeRefundedOrder(int $orderId): void
    {
        DB::transaction(function () use ($orderId): void {
            $order = StorefrontOrder::query()->lockForUpdate()->findOrFail($orderId);
            if ($order->status !== 'refunded') {
                throw new DomainException('Only a fully refunded order can revoke this purchase grant.');
            }

            TelegramAccessGrant::query()->where('storefront_order_id', $orderId)
                ->whereNull('revoked_at')->update(['revoked_at' => now()]);
        }, 3);
    }
}
