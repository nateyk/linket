<?php

namespace App\Messaging\Services;

use App\Messaging\Models\MessagingConversation;
use App\Messaging\Models\MessagingMessage;
use App\Models\User;
use App\Stores\Models\Store;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class MessagingService
{
    public const MAX_MESSAGE_LENGTH = 5000;

    public function assertStoreCanReceiveInquiries(Store $store): void
    {
        abort_unless(config('app.native_messaging_integrated', false), 404);

        abort_unless(
            ($store->profile_config['allow_customer_messages'] ?? true) === true,
            422,
            __('This creator is not accepting new messages.'),
        );
    }

    public function accessibleConversation(User $user, int $conversationId): MessagingConversation
    {
        return MessagingConversation::query()
            ->forUser($user)
            ->with(['store', 'customer', 'creator'])
            ->findOrFail($conversationId);
    }

    public function canAccess(User $user, MessagingConversation $conversation): bool
    {
        if ((int) $conversation->customer_id === (int) $user->id) {
            return true;
        }

        return (int) $conversation->creator_id === (int) $user->id
            && Store::query()
                ->whereKey($conversation->store_id)
                ->where('user_id', $user->id)
                ->exists();
    }

    public function recipientFor(User $sender, MessagingConversation $conversation): User
    {
        return ((int) $conversation->customer_id === (int) $sender->id
            ? $conversation->creator()
            : $conversation->customer()
        )->firstOrFail();
    }

    public function findOrCreate(User $customer, Store $store): MessagingConversation
    {
        $this->assertStoreCanReceiveInquiries($store);

        abort_if((int) $store->user_id === (int) $customer->id, 422, __('You cannot message your own storefront.'));

        $attributes = [
            'store_id' => $store->id,
            'customer_id' => $customer->id,
        ];

        try {
            return DB::transaction(function () use ($attributes, $store, $customer): MessagingConversation {
                return MessagingConversation::query()->firstOrCreate($attributes, [
                    'creator_id' => $store->user_id,
                    'last_message_at' => null,
                ]);
            });
        } catch (QueryException $exception) {
            if (! Str::contains($exception->getMessage(), ['Duplicate entry', 'UNIQUE'])) {
                throw $exception;
            }

            return MessagingConversation::query()
                ->where($attributes)
                ->firstOrFail();
        }
    }

    /** @return array{message: MessagingMessage, created: bool} */
    public function send(
        User $sender,
        MessagingConversation $conversation,
        string $body,
        ?string $clientId = null,
    ): array {
        abort_unless($this->canAccess($sender, $conversation), 403);

        $body = trim($body);
        if ($body === '' || Str::length($body) > self::MAX_MESSAGE_LENGTH) {
            throw ValidationException::withMessages([
                'body' => __('Messages must contain between 1 and :max characters.', [
                    'max' => self::MAX_MESSAGE_LENGTH,
                ]),
            ]);
        }

        $existing = $clientId
            ? MessagingMessage::query()
                ->where('conversation_id', $conversation->id)
                ->where('client_id', $clientId)
                ->first()
            : null;
        if ($existing) {
            return ['message' => $existing->load('sender'), 'created' => false];
        }

        $created = false;
        $message = DB::transaction(function () use ($sender, $conversation, $body, $clientId, &$created): MessagingMessage {
            if ($clientId) {
                $existing = MessagingMessage::query()
                    ->where('conversation_id', $conversation->id)
                    ->where('client_id', $clientId)
                    ->first();
                if ($existing) {
                    return $existing;
                }
            }

            $message = MessagingMessage::query()->create([
                'conversation_id' => $conversation->id,
                'sender_id' => $sender->id,
                'client_id' => $clientId,
                'body' => $body,
            ]);
            $created = true;

            $unreadColumn = (int) $conversation->customer_id === (int) $sender->id
                ? 'creator_unread_count'
                : 'customer_unread_count';
            $conversation->newQuery()
                ->whereKey($conversation->id)
                ->update([
                    $unreadColumn => DB::raw($unreadColumn.' + 1'),
                    'last_message_at' => now(),
                    'updated_at' => now(),
                ]);

            return $message;
        });

        $message->load('sender');

        return ['message' => $message, 'created' => $created];
    }

    public function markRead(User $user, MessagingConversation $conversation): void
    {
        abort_unless($this->canAccess($user, $conversation), 403);

        $column = (int) $conversation->customer_id === (int) $user->id
            ? 'customer_unread_count'
            : 'creator_unread_count';

        $conversation->newQuery()->whereKey($conversation->id)->update([
            $column => 0,
            'updated_at' => now(),
        ]);
    }

    public function unreadCount(User $user): int
    {
        $ownedStoreIds = Store::query()->where('user_id', $user->id)->select('id');

        return (int) MessagingConversation::query()
            ->where(function ($query) use ($user, $ownedStoreIds): void {
                $query->where(function ($query) use ($user): void {
                    $query->where('customer_id', $user->id)
                        ->where('customer_unread_count', '>', 0);
                })->orWhere(function ($query) use ($user, $ownedStoreIds): void {
                    $query->where('creator_id', $user->id)
                        ->whereIn('store_id', $ownedStoreIds)
                        ->where('creator_unread_count', '>', 0);
                });
            })
            ->sum(DB::raw('CASE WHEN customer_id = '.(int) $user->id.' THEN customer_unread_count ELSE creator_unread_count END'));
    }
}
