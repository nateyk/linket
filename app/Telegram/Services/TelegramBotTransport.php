<?php

namespace App\Telegram\Services;

use App\Telegram\Support\TelegramSettings;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

final class TelegramBotTransport
{
    public function send(int $chatId, array $payload): array
    {
        try {
            $response = Http::connectTimeout(3)->timeout(10)->withOptions(['allow_redirects' => false])->post(
                'https://api.telegram.org/bot'.TelegramSettings::get('token').'/sendMessage',
                ['chat_id' => $chatId, ...$payload],
            );
        } catch (ConnectionException) {
            return ['error' => 'connection_error', 'retry' => true];
        }

        if ($response->successful() && $response->json('ok') === true) {
            $messageId = $response->json('result.message_id');

            return ['message_id' => is_int($messageId) ? $messageId : null];
        }

        $code = (int) ($response->json('error_code') ?? $response->status());

        return match (true) {
            $code === 429 => [
                'error' => 'rate_limited',
                'retry' => true,
                'retry_after' => max(1, (int) $response->json('parameters.retry_after')),
            ],
            $code >= 500 => ['error' => 'provider_unavailable', 'retry' => true],
            $code === 403 => ['error' => 'chat_blocked'],
            $code === 400 && str_contains(strtolower((string) $response->json('description')), 'chat not found') => ['error' => 'chat_unreachable'],
            default => ['error' => 'provider_rejected'],
        };
    }
}
