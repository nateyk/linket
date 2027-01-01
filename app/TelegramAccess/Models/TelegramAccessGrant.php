<?php

namespace App\TelegramAccess\Models;

use App\Storefront\Models\StorefrontOrder;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

final class TelegramAccessGrant extends Model
{
    protected $fillable = [
        'storefront_order_id',
        'telegram_access_chat_id',
        'duration_days',
        'starts_at',
        'expires_at',
        'revoked_at',
    ];

    protected $casts = [
        'storefront_order_id' => 'integer',
        'telegram_access_chat_id' => 'integer',
        'duration_days' => 'integer',
        'starts_at' => 'immutable_datetime',
        'expires_at' => 'immutable_datetime',
        'revoked_at' => 'immutable_datetime',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(StorefrontOrder::class, 'storefront_order_id');
    }

    /**
     * Active purchase rights, not a claim that Telegram membership exists.
     * The order is the canonical buyer owner (including verified guest claims).
     */
    public function scopeActiveForBuyerInChat(
        Builder $query,
        int $buyerId,
        int $chatId,
        CarbonInterface $at,
    ): Builder {
        return $query->where('telegram_access_chat_id', $chatId)
            ->whereNull('revoked_at')
            ->where('starts_at', '<=', $at)
            ->where(function (Builder $window) use ($at): void {
                $window->whereNull('expires_at')->orWhere('expires_at', '>', $at);
            })
            ->whereHas('order', function (Builder $order) use ($buyerId): void {
                $order->where('buyer_user_id', $buyerId)
                    ->whereIn('status', ['paid', 'completed', 'fulfilled'])
                    ->where('gross_amount_cents', '>', 0)
                    ->whereNotNull('paid_at')
                    ->whereHas('buyer', function (Builder $buyer): void {
                        $buyer->whereNotNull('email_verified_at')->whereNull('banned_at');
                    });
            });
    }
}
