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
        if (!$order->isPending()) {
            throw new DomainException('Telegram access terms must be captured before payment.');
        }
        if ($order->gross_amount_cents <= 0) {
            throw new DomainException('Telegram access requires a positive purchase amount.');
        }
    }

    private function assertPublishedProduct(DigitalProduct $product, StorefrontOrder $order): void
    {
        if ($product->type !== self::PRODUCT_TYPE) {
            throw new DomainException('The order is not a Telegram access offer.');
        }
        if (!$product->isApproved()) {
            throw new DomainException('The Telegram access offer has not been approved.');
        }
        if ((int) $product->user_id !== (int) $order->creator_id) {
            throw new DomainException('The Telegram access offer creator does not match the order.');
        }
    }

    private function lockedOffer(DigitalProduct $product): object
    {
        $offer = DB::table('telegram_access_offers')
            ->where('digital_product_id', $product->id)->lockForUpdate()->first();
        if (!$offer) {
            throw new DomainException('Telegram access terms are missing.');
        }
        if (AccessTerm::tryFrom((int) $offer->duration_days) === null) {
            throw new DomainException('The Telegram access duration is not supported.');
        }

        return $offer;
    }

    private function lockedVerifiedChat(DigitalProduct $product, object $offer): object
    {
        $chat = DB::table('telegram_access_chats')
            ->where('id', $offer->telegram_access_chat_id)->lockForUpdate()->first();
        if (!$chat) {
            throw new DomainException('The Telegram access offer is not connected.');
        }
        if ((int) $chat->workspace_id !== (int) $product->workspace_id) {
            throw new DomainException('The Telegram access chat belongs to another workspace.');
        }
        $this->assertVerifiedChat($chat);

        return $chat;
    }

    private function assertVerifiedChat(object $chat): void
    {
        if ($chat->verified_at === null) {
            throw new DomainException('The Telegram access chat is not verified.');
        }
        if ($chat->disconnected_at !== null) {
            throw new DomainException('The Telegram access chat is disconnected.');
        }
        if (!in_array($chat->chat_type, ['group', 'supergroup', 'channel'], true)) {
            throw new DomainException('This Telegram chat type cannot sell access.');
        }
        if ((int) $chat->telegram_chat_id >= 0) {
            throw new DomainException('The Telegram chat identifier is invalid.');
        }
    }

    public function activateForOrder(int $orderId): TelegramAccessGrant
    {
        return DB::transaction(function () use ($orderId): TelegramAccessGrant {
            $order = StorefrontOrder::query()->lockForUpdate()->findOrFail($orderId);
            $grant = TelegramAccessGrant::query()->where('storefront_order_id', $orderId)
                ->lockForUpdate()->firstOrFail();

            $this->assertPaidOrder($order);
            if ($grant->starts_at !== null) {
                return $grant;
            }
            if ($grant->revoked_at !== null) {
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
        if (!$order->isPaid()) {
            throw new DomainException('Only paid orders can activate Telegram access.');
        }
        if (!$order->paid_at) {
            throw new DomainException('The order is missing a verified payment time.');
        }
        if ($order->gross_amount_cents <= 0) {
            throw new DomainException('Telegram access requires a positive purchase amount.');
        }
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
