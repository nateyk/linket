<?php

namespace App\TelegramAccess\Bot;

use App\Models\User;
use Common\Workspaces\Models\Workspace;
use DomainException;
use Illuminate\Support\Facades\DB;

final class TelegramAccessChatRegistration
{
    public function __construct(private readonly TelegramChatVerifier $verifier) {}

    public function connect(int $actorId, int $workspaceId, int $telegramChatId): int
    {
        $ownerId = $this->assertOwnerIdentity($actorId, $workspaceId);

        // Read-only provider calls stay outside the DB locks.
        $evidence = $this->verifier->verifyPrivateOwnedChat($telegramChatId, $ownerId);

        return DB::transaction(function () use ($actorId, $workspaceId, $evidence): int {
            $ownerId = $this->assertOwnerIdentity($actorId, $workspaceId, lock: true);
            throw_unless($ownerId === $evidence->ownerTelegramId, DomainException::class, 'Telegram owner changed during verification.');

            return $this->registerVerifiedChat($workspaceId, $evidence);
        }, 3);
    }

    private function assertOwnerIdentity(int $actorId, int $workspaceId, bool $lock = false): int
    {
        $user = User::query()->when($lock, fn ($query) => $query->lockForUpdate())->findOrFail($actorId);
        throw_unless($user->email_verified_at !== null, DomainException::class, 'Verify your Linket email first.');
        throw_unless(filled($user->email), DomainException::class, 'Verify your Linket email first.');
        throw_if($user->isBanned(), DomainException::class, 'This Linket account is unavailable.');

        $workspace = Workspace::query()->when($lock, fn ($query) => $query->lockForUpdate())->findOrFail($workspaceId);
        throw_unless($workspace->owner_id === $actorId, DomainException::class, 'Only the workspace owner can connect a Telegram chat.');

        $identity = DB::table('telegram_access_identities')->where('user_id', $actorId)
            ->when($lock, fn ($query) => $query->lockForUpdate())->first();
        throw_unless($identity !== null, DomainException::class, 'Connect your Telegram access identity first.');

        return (int) $identity->telegram_user_id;
    }

    private function registerVerifiedChat(int $workspaceId, TelegramChatEvidence $evidence): int
    {
        $attributes = [
            'telegram_chat_id' => $evidence->chatId,
            'workspace_id' => $workspaceId,
            'chat_type' => $evidence->chatType,
            'telegram_owner_user_id' => $evidence->ownerTelegramId,
            'verified_at' => now(),
            'disconnected_at' => null,
            'updated_at' => now(),
        ];
        // A global unique chat ID prevents two workspaces from claiming the
        // same channel, including concurrent connections.
        DB::table('telegram_access_chats')->insertOrIgnore([...$attributes, 'created_at' => now()]);
        $chat = DB::table('telegram_access_chats')->where('telegram_chat_id', $evidence->chatId)->lockForUpdate()->first();
        throw_unless($chat !== null, DomainException::class, 'Telegram chat could not be connected.');
        throw_unless((int) $chat->workspace_id === $workspaceId, DomainException::class, 'This Telegram chat is already connected to another workspace.');

        DB::table('telegram_access_chats')->where('id', $chat->id)->update($attributes);

        return (int) $chat->id;
    }
}
