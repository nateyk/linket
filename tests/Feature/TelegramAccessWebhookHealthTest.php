<?php

namespace Tests\Feature;

use App\TelegramAccess\Bot\TelegramAccessBotReader;
use App\TelegramAccess\Bot\TelegramChatHealth;
use App\TelegramAccess\Bot\TelegramChatVerifier;
use DomainException;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\Psr7\Response;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class TelegramAccessWebhookHealthTest extends TestCase
{
    private const URL = 'https://qa.example.test/integrations/telegram-access/webhook';

    public function testDedicatedWebhookMustConfirmDrainedMembershipEvents(): void
    {
        $this->health([])->assertWebhookReadyForRemoval(now()->timestamp - 60);
        $this->addToAssertionCount(1);
    }

    #[DataProvider('unhealthy')]
    public function testWebhookFaultBlocksRemoval(array $override): void
    {
        $this->expectException(DomainException::class);
        $this->health($override)->assertWebhookReadyForRemoval(now()->timestamp - 60);
    }

    public static function unhealthy(): array
    {
        return [
            'unrelated webhook' => [['url' => 'https://other.example.test']],
            'pending update delivery' => [['pending_update_count' => 1]],
            'membership events disabled' => [['allowed_updates' => ['message']]],
            'delivery error after grant' => [['last_error_date' => 2147483647]],
            'synchronization error after grant' => [['last_synchronization_error_date' => 2147483647]],
        ];
    }

    private function health(array $override): TelegramChatHealth
    {
        config()->set('telegram-access.bot_token', '123456789:synthetic_token_for_tests_only');
        config()->set('telegram-access.webhook_url', self::URL);
        $result = array_replace(['url' => self::URL, 'pending_update_count' => 0, 'allowed_updates' => ['message', 'chat_member', 'chat_join_request']], $override);
        $reader = new TelegramAccessBotReader(new Client(['handler' => new MockHandler([new Response(200, [], json_encode(['ok' => true, 'result' => $result], JSON_THROW_ON_ERROR))])]));
        return new TelegramChatHealth(new TelegramChatVerifier($reader), $reader);
    }
}
