<?php

namespace App\TelegramAccess\Http;

use App\Storefront\Models\StorefrontOrder;
use App\TelegramAccess\Models\TelegramAccessGrant;
use Illuminate\Support\Facades\DB;

final class TelegramPurchaseAccess
{
    public function order(int $buyerId, string $uuid): StorefrontOrder
    {
        return StorefrontOrder::query()->where('uuid', $uuid)
            ->where('buyer_user_id', $buyerId)->where('telegram_access_order', true)->firstOrFail();
    }

    public function grant(StorefrontOrder $order): TelegramAccessGrant
    {
        return TelegramAccessGrant::query()->where('storefront_order_id', $order->id)->firstOrFail();
    }

    public function active(StorefrontOrder $order, TelegramAccessGrant $grant): bool
    {
        return TelegramAccessGrant::query()->whereKey($grant->id)
            ->activeForBuyerInChat((int) $order->buyer_user_id, $grant->telegram_access_chat_id, now())->exists();
    }

    public function membershipStatus(StorefrontOrder $order, TelegramAccessGrant $grant): string
    {
        $identity = DB::table('telegram_access_identities')->where('user_id', $order->buyer_user_id)->value('id');
        if (!$identity) {
            return 'connect_required';
        }
        $status = DB::table('telegram_access_memberships')->where('telegram_access_identity_id', $identity)
            ->where('telegram_access_chat_id', $grant->telegram_access_chat_id)->value('status');

        return match ($status) {
            'managed', 'external' => 'joined',
            'approving', 'approval_uncertain', 'removing', 'removal_uncertain' => 'needs_review',
            'pending' => 'join_pending',
            default => 'join_available',
        };
    }
}
