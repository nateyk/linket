<?php

namespace App\TelegramAccess\Bot;

use App\TelegramAccess\TelegramAccessQaGate;
use DomainException;

final class TelegramAccessQaWebhookSetup
{
    public function __construct(
        private readonly TelegramAccessQaGate $gate,
        private readonly TelegramAccessBotReader $reader,
        private readonly TelegramAccessBotTransport $transport,
    ) {}

    public function configure(): void
    {
        $this->gate->assertTestMerchant();
        $this->gate->assertDistinctBot();
        $this->assertExpectedBot();
        $url = (string) config('telegram-access.webhook_url');
        $previous = $this->reader->webhookInfo();
        throw_unless(in_array($previous['url'] ?? null, ['', $url], true), DomainException::class, 'The bot already has a different webhook; no change was made.');

        $this->transport->success('setWebhook', [
            'url' => $url,
            'secret_token' => (string) config('telegram-access.webhook_secret'),
            'allowed_updates' => ['message', 'chat_join_request', 'chat_member', 'my_chat_member'],
            'max_connections' => 2,
            'drop_pending_updates' => false,
        ]);
        $info = $this->reader->webhookInfo();
        throw_unless(($info['url'] ?? null) === $url, DomainException::class, 'Dedicated QA webhook could not be verified.');
        throw_unless(in_array('chat_member', (array) ($info['allowed_updates'] ?? []), true), DomainException::class, 'Telegram membership updates are not enabled.');
    }

    private function assertExpectedBot(): void
    {
        $identity = $this->reader->identity();
        throw_unless(($identity['id'] ?? null) === TelegramAccessBotId::configured()
            && ($identity['is_bot'] ?? null) === true
            && strcasecmp((string) ($identity['username'] ?? ''), (string) config('telegram-access.bot_username')) === 0,
            DomainException::class, 'Dedicated QA bot identity did not match.');
    }
}
