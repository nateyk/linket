<?php

namespace App\TelegramAccess\Bot;

use DomainException;
use GuzzleHttp\Client;
use GuzzleHttp\ClientInterface;
use Throwable;

/**
 * Restricted read-only Bot API surface. No existing notification bot token,
 * webhook registration, arbitrary endpoints, or membership mutations.
 */
final class TelegramAccessBotReader
{
    public function __construct(private readonly ?ClientInterface $client = null) {}

    public function identity(): array
    {
        return $this->request('getMe');
    }

    public function chat(int $chatId): array
    {
        return $this->request('getChat', ['chat_id' => $chatId]);
    }

    public function member(int $chatId, int $userId): array
    {
        return $this->request('getChatMember', ['chat_id' => $chatId, 'user_id' => $userId]);
    }

    private function request(string $method, array $payload = []): array
    {
        $token = (string) config('telegram-access.bot_token');
        throw_unless(preg_match('/\A[0-9]{5,16}:[A-Za-z0-9_-]{20,100}\z/D', $token), DomainException::class, 'Telegram access bot is not configured.');

        try {
            // A separate Guzzle client avoids the application's Laravel HTTP
            // request events carrying a token-bearing URL into normal logs.
            $response = ($this->client ?? new Client())->request(
                'POST',
                'https://api.telegram.org/bot' . $token . '/' . $method,
                [
                    'json' => $payload,
                    'connect_timeout' => 3,
                    'timeout' => 8,
                    'allow_redirects' => false,
                    'http_errors' => false,
                    'verify' => true,
                ],
            );
            $body = json_decode((string) $response->getBody(), true, 512, JSON_THROW_ON_ERROR);
            throw_unless($response->getStatusCode() === 200, DomainException::class);
            throw_unless(data_get($body, 'ok') === true, DomainException::class);
            $result = data_get($body, 'result');
            throw_unless(is_array($result), DomainException::class);

            return $result;
        } catch (Throwable) {
            // Never attach the upstream exception: its URL contains a secret.
            throw new DomainException('Telegram access bot could not verify the request.');
        }
    }
}
