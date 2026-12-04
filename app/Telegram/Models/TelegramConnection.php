<?php

namespace App\Telegram\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

final class TelegramConnection extends Model
{
    protected $guarded = [];

    protected $casts = [
        'telegram_user_id' => 'integer',
        'telegram_chat_id' => 'integer',
        'delivery_blocked_at' => 'datetime',
        'connected_at' => 'datetime',
        'last_seen_at' => 'datetime',
        'notifications_enabled' => 'boolean',
        'notification_preferences' => 'array',
        'last_delivery_at' => 'datetime',
        'last_failed_at' => 'datetime',
        'consecutive_failures' => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (self $connection): void {
            $connection->generation ??= Str::uuid()->toString();
        });
    }

    public function isPrivateChat(): bool
    {
        return $this->revoked_at === null && $this->telegram_chat_id > 0
            && $this->telegram_chat_id === $this->telegram_user_id;
    }

    /** @return array<string, bool> */
    public function notificationPreferences(): array
    {
        return \App\Telegram\Support\TelegramNotificationPreferences::normalize(
            $this->notification_preferences,
        );
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
