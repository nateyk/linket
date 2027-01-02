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

            $this->assertPendingPaidOfferOrder($order);
            $product = DigitalProduct::query()->lockForUpdate()->findOrFail($order->digital_product_id);
            $this->assertPublishedProduct($product, $order);

            $offer = $this->lockedOffer($product);
            $chat = $this->lockedVerifiedChat($product, $offer);

            return TelegramAccessGrant::query()->create([
                'storefront_order_id' => $order->id,
                'telegram_access_chat_id' => $chat->id,
                'duration_days' => $offer->duration_days,
            ]);
        }, 3);
    }

    private function assertPendingPaidOfferOrder(StorefrontOrder $order): void
    {
        throw_unless($order->isPending(), DomainException::class, 'Telegram access terms must be captured before payment.');
        throw_unless($order->gross_amount_cents > 0, DomainException::class, 'Telegram access requires a positive purchase amount.');
    }

    private function assertPublishedProduct(DigitalProduct $product, StorefrontOrder $order): void
    {
        throw_unless($product->type === self::PRODUCT_TYPE, DomainException::class, 'The order is not a Telegram access offer.');
        throw_unless($product->isApproved(), DomainException::class, 'The Telegram access offer has not been approved.');
        throw_unless((int) $product->user_id === (int) $order->creator_id, DomainException::class, 'The Telegram access offer creator does not match the order.');
        throw_unless($product->price_cents === $order->gross_amount_cents, DomainException::class, 'The Telegram access offer price changed.');
        throw_unless(strtoupper($product->currency) === strtoupper($order->currency), DomainException::class, 'The Telegram access offer currency changed.');
    }

    private function lockedOffer(DigitalProduct $product): object
    {
        $offer = DB::table('telegram_access_offers')
            ->where('digital_product_id', $product->id)->lockForUpdate()->first();
        throw_unless($offer !== null, DomainException::class, 'Telegram access terms are missing.');
        throw_unless(AccessTerm::tryFrom((int) $offer->duration_days) !== null, DomainException::class, 'The Telegram access duration is not supported.');

        return $offer;
    }

    private function lockedVerifiedChat(DigitalProduct $product, object $offer): object
    {
        $chat = DB::table('telegram_access_chats')
            ->where('id', $offer->telegram_access_chat_id)->lockForUpdate()->first();
        throw_unless($chat !== null, DomainException::class, 'The Telegram access offer is not connected.');
        throw_unless((int) $chat->workspace_id === (int) $product->workspace_id, DomainException::class, 'The Telegram access chat belongs to another workspace.');
        $this->assertVerifiedChat($chat);

        return $chat;
    }

    private function assertVerifiedChat(object $chat): void
    {
        throw_unless($chat->verified_at !== null, DomainException::class, 'The Telegram access chat is not verified.');
        throw_unless($chat->disconnected_at === null, DomainException::class, 'The Telegram access chat is disconnected.');
        throw_unless(in_array($chat->chat_type, ['group', 'supergroup', 'channel'], true), DomainException::class, 'This Telegram chat type cannot sell access.');
        throw_unless((int) $chat->telegram_chat_id < 0, DomainException::class, 'The Telegram chat identifier is invalid.');
    }

    public function activateForOrder(int $orderId): TelegramAccessGrant
    {
        return DB::transaction(function () use ($orderId): TelegramAccessGrant {
            $order = StorefrontOrder::query()->lockForUpdate()->findOrFail($orderId);
            $grant = TelegramAccessGrant::query()->where('storefront_order_id', $orderId)
                ->lockForUpdate()->firstOrFail();

            $this->assertPaidOrder($order);
            if ($grant->revoked_at !== null) {
                return $grant;
            }
            if ($grant->starts_at !== null) {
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

    private function assertPaidOrder(StorefrontOrder $order): void
    {
        throw_unless($order->isPaid(), DomainException::class, 'Only paid orders can activate Telegram access.');
        throw_unless($order->paid_at !== null, DomainException::class, 'The order is missing a verified payment time.');
        throw_unless($order->gross_amount_cents > 0, DomainException::class, 'Telegram access requires a positive purchase amount.');
    }

    public function revokeRefundedOrder(int $orderId): void
    {
        DB::transaction(function () use ($orderId): void {
            $order = StorefrontOrder::query()->lockForUpdate()->findOrFail($orderId);
            throw_unless($order->status === 'refunded', DomainException::class, 'Only a fully refunded order can revoke this purchase grant.');

            TelegramAccessGrant::query()->where('storefront_order_id', $orderId)
                ->whereNull('revoked_at')->update(['revoked_at' => now()]);
        }, 3);
    }
}
