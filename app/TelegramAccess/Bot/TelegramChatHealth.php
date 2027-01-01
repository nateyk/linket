<?php

namespace App\TelegramAccess\Bot;

use Common\Workspaces\Models\Workspace;
use DomainException;
use Illuminate\Support\Facades\DB;

class TelegramChatHealth
{
    public function __construct(private readonly TelegramChatVerifier $verifier) {}

    public function verify(int $chatRecordId): void
    {
        $chat = DB::table('telegram_access_chats')->where('id', $chatRecordId)->first();
        throw_unless($chat !== null, DomainException::class, 'Telegram access chat is unavailable.');
        throw_unless($chat->verified_at !== null && $chat->disconnected_at === null, DomainException::class, 'Telegram access chat is disconnected.');
        $owner = Workspace::query()->whereKey($chat->workspace_id)->value('owner_id');
        $identity = DB::table('telegram_access_identities')->where('user_id', $owner)->value('telegram_user_id');
        throw_unless($identity !== null && (int) $identity === (int) $chat->telegram_owner_user_id, DomainException::class, 'Telegram access ownership changed.');
        $evidence = $this->verifier->verifyPrivateOwnedChat((int) $chat->telegram_chat_id, (int) $identity);
        throw_unless($evidence->chatType === $chat->chat_type, DomainException::class, 'Telegram chat type changed.');
        throw_unless(in_array($evidence->chatType, ['supergroup', 'channel'], true), DomainException::class, 'Telegram access requires a private supergroup or channel.');
    }
}
