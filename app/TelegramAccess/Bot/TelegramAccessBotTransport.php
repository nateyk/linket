<?php

namespace App\TelegramAccess\Bot;

use DomainException;
use GuzzleHttp\Client;
use GuzzleHttp\ClientInterface;
use Throwable;

/** Named access-bot operations only. No URL or method input from web requests. */
final class TelegramAccessBotTransport
{
    private const METHODS = [
        'getMe', 'getChat', 'getChatMember', 'getWebhookInfo', 'setWebhook', 'createChatInviteLink',
        'approveChatJoinRequest', 'revokeChatInviteLink', 'unbanChatMember', 'sendMessage',
    ];

    public function __construct(private readonly ?ClientInterface $client = null) {}

    public function call(string $method, array $payload = []): mixed
    {
        throw_unless(in_array($method, self::METHODS, true), DomainException::class, 'Unsupported Telegram access operation.');
        if (config('telegram-access.qa_only')) {
            app(\App\TelegramAccess\TelegramAccessQaGate::class)->assertDistinctBot();
        }
        $token = (string) config('telegram-access.bot_token');
        throw_unless(preg_match('/\A[0-9]{5,16}:[A-Za-z0-9_-]{20,100}\z/D', $token), DomainException::class, 'Telegram access bot is not configured.');

        try {
            $response = ($this->client ?? new Client())->request(
                'POST',
                'https://api.telegram.org/bot' . $token . '/' . $method,
                [
                    'json' => $payload === [] ? (object) [] : $payload,
                    'connect_timeout' => 2,
                    'timeout' => 5,
                    'allow_redirects' => false,
                    'http_errors' => false,
                    'verify' => true,
                ],
            );
            $body = json_decode((string) $response->getBody(), true, 512, JSON_THROW_ON_ERROR);
            throw_unless($response->getStatusCode() === 200, DomainException::class);
            throw_unless(data_get($body, 'ok') === true, DomainException::class);

            return data_get($body, 'result');
        } catch (Throwable) {
            // The upstream exception may contain the bot token or invite link.
            throw new DomainException('Telegram access bot could not verify the request.');
        }
    }

    public function objectResult(string $method, array $payload = []): array
    {
        $result = $this->call($method, $payload);
        throw_unless(is_array($result), DomainException::class, 'Telegram access bot could not verify the request.');

        return $result;
    }

    public function success(string $method, array $payload): void
    {
        throw_unless($this->call($method, $payload) === true, DomainException::class, 'Telegram access bot could not verify the request.');
    }
}
