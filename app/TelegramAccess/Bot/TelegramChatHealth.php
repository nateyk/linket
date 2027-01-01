<?php

namespace App\TelegramAccess\Bot;

use Common\Workspaces\Models\Workspace;
use DomainException;
use Illuminate\Support\Facades\DB;

class TelegramChatHealth
{
    public function __construct(
        private readonly TelegramChatVerifier $verifier,
        private readonly TelegramAccessBotReader $reader,
    ) {}

    public function verify(int $chatRecordId): void
    {
        $chat = $this->connectedChat($chatRecordId);
        $identity = $this->ownerIdentity($chat);
        $evidence = $this->verifier->verifyPrivateOwnedChat((int) $chat->telegram_chat_id, $identity);
        $fresh = $this->connectedChat($chatRecordId);
        throw_unless((int) $fresh->telegram_chat_id === $evidence->chatId, DomainException::class, 'Telegram chat identity changed.');
        throw_unless($fresh->chat_type === $evidence->chatType, DomainException::class, 'Telegram chat type changed.');
        throw_unless($this->ownerIdentity($fresh) === $evidence->ownerTelegramId, DomainException::class, 'Telegram access ownership changed during verification.');
    }

    private function connectedChat(int $id): object
    {
        $chat = DB::table('telegram_access_chats')->where('id', $id)->first();
        throw_unless($chat !== null, DomainException::class, 'Telegram access chat is unavailable.');
        throw_unless($chat->verified_at !== null && $chat->disconnected_at === null, DomainException::class, 'Telegram access chat is disconnected.');
        throw_unless(in_array($chat->chat_type, ['supergroup', 'channel'], true), DomainException::class, 'Telegram access requires a private supergroup or channel.');

        return $chat;
    }

    private function ownerIdentity(object $chat): int
    {
        $owner = Workspace::query()->whereKey($chat->workspace_id)->value('owner_id');
        $identity = DB::table('telegram_access_identities')->where('user_id', $owner)->value('telegram_user_id');
        throw_unless($identity !== null && (int) $identity === (int) $chat->telegram_owner_user_id, DomainException::class, 'Telegram access ownership changed.');

        return (int) $identity;
    }

    public function assertWebhookReadyForRemoval(int $approvedAt): void
    {
        $url = (string) config('telegram-access.webhook_url');
        throw_unless(str_starts_with($url, 'https://') && str_ends_with($url, '/integrations/telegram-access/webhook'), DomainException::class, 'Telegram access webhook is not configured.');
        $info = $this->reader->webhookInfo();
        throw_unless(($info['url'] ?? null) === $url, DomainException::class, 'Telegram access webhook identity changed.');
        throw_unless(($info['pending_update_count'] ?? null) === 0, DomainException::class, 'Telegram membership updates are still pending.');
        throw_unless(in_array('chat_member', (array) ($info['allowed_updates'] ?? []), true), DomainException::class, 'Telegram membership evidence is unavailable.');
        throw_unless((int) ($info['last_error_date'] ?? 0) < $approvedAt, DomainException::class, 'Telegram update delivery needs manual review.');
        throw_unless((int) ($info['last_synchronization_error_date'] ?? 0) < $approvedAt, DomainException::class, 'Telegram update synchronization needs manual review.');
    }
}
