<?php

namespace App\TelegramAccess\Bot;

use DomainException;

final class TelegramAccessMembershipApi
{
    public function __construct(private readonly TelegramAccessBotTransport $transport) {}

    public function createInvite(int $chatId, int $expiresAt): string
    {
        $invite = $this->transport->objectResult('createChatInviteLink', [
            'chat_id' => $chatId,
            'expire_date' => $expiresAt,
            'creates_join_request' => true,
        ]);
        $link = $invite['invite_link'] ?? null;
        throw_unless(is_string($link), DomainException::class, 'Telegram did not return a private join-request link.');
        throw_unless(preg_match('~\Ahttps://t\.me/(?:\+|joinchat/)[A-Za-z0-9_-]{8,128}\z~D', $link), DomainException::class, 'Telegram returned an unsupported invitation.');
        throw_unless(($invite['creates_join_request'] ?? null) === true, DomainException::class, 'Telegram returned a direct-join invitation.');
        throw_unless(($invite['is_revoked'] ?? null) === false, DomainException::class, 'Telegram returned a revoked invitation.');
        throw_unless(($invite['expire_date'] ?? null) === $expiresAt, DomainException::class, 'Telegram invitation expiry did not match.');

        return $link;
    }

    public function approve(int $chatId, int $telegramUserId): void
    {
        $this->transport->success('approveChatJoinRequest', ['chat_id' => $chatId, 'user_id' => $telegramUserId]);
    }

    public function revokeInvite(int $chatId, string $link): void
    {
        $result = $this->transport->objectResult('revokeChatInviteLink', ['chat_id' => $chatId, 'invite_link' => $link]);
        throw_unless(($result['is_revoked'] ?? null) === true, DomainException::class, 'Telegram invitation revocation was not confirmed.');
    }

    /** Only used after verifying a Linket-managed current member, never a ban. */
    public function removeCurrentMember(int $chatId, int $telegramUserId): void
    {
        // Bot API documents that unbanChatMember with this parameter false
        // removes a current member while allowing a subsequent join request.
        $this->transport->success('unbanChatMember', [
            'chat_id' => $chatId,
            'user_id' => $telegramUserId,
            'only_if_banned' => false,
        ]);
    }

    public function sendPrivateConfirmation(int $telegramUserId, string $code): void
    {
        $this->transport->objectResult('sendMessage', [
            'chat_id' => $telegramUserId,
            'text' => 'Linket Access confirmation code: ' . $code . '. Enter this code only on your signed-in Linket page.',
        ]);
    }
}
