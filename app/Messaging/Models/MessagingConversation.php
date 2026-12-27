<?php

namespace App\Messaging\Models;

use App\Models\User;
use App\Stores\Models\Store;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class MessagingConversation extends Model
{
    protected $guarded = ['id'];

    protected $casts = [
        'id' => 'integer',
        'store_id' => 'integer',
        'customer_id' => 'integer',
        'creator_id' => 'integer',
        'customer_unread_count' => 'integer',
        'creator_unread_count' => 'integer',
        'last_message_at' => 'datetime',
    ];

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'store_id');
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'customer_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'creator_id');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(MessagingMessage::class, 'conversation_id');
    }

    public function latestMessage(): HasOne
    {
        return $this->hasOne(MessagingMessage::class, 'conversation_id')->latestOfMany();
    }

    public function scopeForUser(Builder $query, User $user): Builder
    {
        $ownedStoreIds = Store::query()->where('user_id', $user->id)->select('id');

        return $query->where(function (Builder $query) use ($user, $ownedStoreIds): void {
            $query->where('customer_id', $user->id)
                ->orWhere(function (Builder $query) use ($user, $ownedStoreIds): void {
                    $query->where('creator_id', $user->id)
                        ->whereIn('store_id', $ownedStoreIds);
                });
        });
    }
}
