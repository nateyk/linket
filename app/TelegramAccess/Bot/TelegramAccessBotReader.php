<?php

namespace App\TelegramAccess\Bot;

use GuzzleHttp\ClientInterface;

/** Read-only interface used for identity, private chat and permission checks. */
final class TelegramAccessBotReader
{
    public function __construct(private readonly ?ClientInterface $client = null) {}

    public function identity(): array
    {
        return $this->transport()->objectResult('getMe');
    }

    public function chat(int $chatId): array
    {
        return $this->transport()->objectResult('getChat', ['chat_id' => $chatId]);
    }

    public function member(int $chatId, int $userId): array
    {
        return $this->transport()->objectResult('getChatMember', ['chat_id' => $chatId, 'user_id' => $userId]);
    }

    public function webhookInfo(): array
    {
        return $this->transport()->objectResult('getWebhookInfo');
    }

    private function transport(): TelegramAccessBotTransport
    {
        return new TelegramAccessBotTransport($this->client);
    }
}
