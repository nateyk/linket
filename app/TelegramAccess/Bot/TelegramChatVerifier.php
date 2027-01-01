<?php

namespace App\TelegramAccess\Bot;

use DomainException;

final class TelegramChatVerifier
{
    public function __construct(private readonly TelegramAccessBotReader $bot) {}

    public function verifyPrivateOwnedChat(int $chatId, int $ownerId): TelegramChatEvidence
    {
        throw_unless($chatId < 0, DomainException::class, 'Choose a private Telegram group or channel.');
        throw_unless($ownerId > 0, DomainException::class, 'Connect your Telegram account first.');

        $botId = $this->verifiedBotId($this->bot->identity());
        $chat = $this->bot->chat($chatId);
        $this->assertPrivateChat($chat, $chatId);
        $this->assertBotPermissions($this->bot->member($chatId, $botId), $botId);
        $this->assertOwner($this->bot->member($chatId, $ownerId), $ownerId);

        return new TelegramChatEvidence($chatId, $chat['type'], $ownerId);
    }

    private function verifiedBotId(array $identity): int
    {
        $id = $identity['id'] ?? null;
        throw_unless(is_int($id), DomainException::class, 'Telegram access bot identity is invalid.');
        throw_unless($id > 0, DomainException::class, 'Telegram access bot identity is invalid.');
        throw_unless(($identity['is_bot'] ?? null) === true, DomainException::class, 'Telegram access bot identity is invalid.');

        return $id;
    }

    private function assertPrivateChat(array $chat, int $chatId): void
    {
        throw_unless(($chat['id'] ?? null) === $chatId, DomainException::class, 'Telegram chat identity did not match.');
        throw_unless(in_array($chat['type'] ?? null, ['group', 'supergroup', 'channel'], true), DomainException::class, 'Choose a Telegram group or channel.');
        throw_unless(empty($chat['username']), DomainException::class, 'Paid access requires a private Telegram chat.');
        throw_unless(empty($chat['active_usernames']), DomainException::class, 'Paid access requires a private Telegram chat.');
    }

    private function assertBotPermissions(array $member, int $botId): void
    {
        throw_unless(data_get($member, 'user.id') === $botId, DomainException::class, 'Telegram access bot identity did not match.');
        throw_unless(data_get($member, 'user.is_bot') === true, DomainException::class, 'Telegram access bot identity did not match.');
        throw_unless(($member['status'] ?? null) === 'administrator', DomainException::class, 'Add the Linket Access bot as a chat administrator.');
        throw_unless(($member['can_invite_users'] ?? null) === true, DomainException::class, 'The access bot must be allowed to manage invitations.');
        throw_unless(($member['can_restrict_members'] ?? null) === true, DomainException::class, 'The access bot must be allowed to manage memberships.');
    }

    private function assertOwner(array $member, int $ownerId): void
    {
        throw_unless(data_get($member, 'user.id') === $ownerId, DomainException::class, 'Telegram chat owner did not match.');
        throw_unless(data_get($member, 'user.is_bot') === false, DomainException::class, 'Telegram chat owner must be a person.');
        throw_unless(($member['status'] ?? null) === 'creator', DomainException::class, 'Only the Telegram chat owner can connect this chat.');
    }
}
