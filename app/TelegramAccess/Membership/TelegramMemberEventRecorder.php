<?php

namespace App\TelegramAccess\Membership;

use Illuminate\Support\Facades\DB;

final class TelegramMemberEventRecorder
{
    /** Persist only known chat/identity evidence; never store the raw update. */
    public function record(int $updateId, array $payload): void
    {
        $event = TelegramMemberEvent::fromUpdate($payload);
        if ($event === null) {
            return;
        }
        $memberId = DB::table('telegram_access_memberships as membership')
            ->join('telegram_access_chats as chat', 'chat.id', '=', 'membership.telegram_access_chat_id')
            ->join('telegram_access_identities as identity', 'identity.id', '=', 'membership.telegram_access_identity_id')
            ->where('chat.telegram_chat_id', $event->chatId)
            ->where('identity.telegram_user_id', $event->telegramUserId)->value('membership.id');
        if ($memberId === null) {
            return;
        }

        DB::table('telegram_access_member_events')->insertOrIgnore([
            'update_id' => $updateId, 'telegram_access_membership_id' => $memberId,
            'access_bot_user_id' => $event->botId, 'event_at' => $event->eventAt,
            ...$event->transition, 'created_at' => now(),
        ]);
    }
}
