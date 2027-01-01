<?php

namespace Tests\Feature;

use App\Telegram\Support\TelegramSettings;
use App\TelegramAccess\Bot\TelegramAccessQaWebhookSetup;
use App\TelegramAccess\TelegramAccessQaConfiguration;
use App\TelegramAccess\TelegramAccessQaGate;
use DomainException;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Feature\Concerns\BuildsTelegramMembershipFixtures;
use Tests\TestCase;

class TelegramQaWebhookSetupTest extends TestCase
{
    use BuildsTelegramMembershipFixtures;
    use DatabaseTransactions;

    public function testIsolatedTestMerchantConfiguresOnlyDedicatedWebhookWithoutDroppingUpdates(): void
    {
        $history = [];
        $url = TelegramAccessQaConfiguration::ORIGIN . '/integrations/telegram-access/webhook';
        $this->configureQa([
            $this->expectedBot(), ['url' => ''], true,
            ['url' => $url, 'allowed_updates' => ['message', 'chat_join_request', 'chat_member', 'my_chat_member']],
        ], $history);

        app(TelegramAccessQaWebhookSetup::class)->configure();

        $this->assertCount(4, $history);
        $this->assertStringEndsWith('/setWebhook', $history[2]['request']->getUri()->getPath());
        $payload = json_decode((string) $history[2]['request']->getBody(), true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame($url, $payload['url']);
        $this->assertSame(2, $payload['max_connections']);
        $this->assertFalse($payload['drop_pending_updates']);
        $this->assertContains('chat_member', $payload['allowed_updates']);
        $this->assertTrue(hash_equals(self::SECRET, $payload['secret_token']));
    }

    public function testExistingForeignWebhookIsNotOverwritten(): void
    {
        $history = [];
        $this->configureQa([$this->expectedBot(), ['url' => 'https://example.test/existing']], $history);
        try {
            app(TelegramAccessQaWebhookSetup::class)->configure();
            $this->fail('Foreign webhook should be preserved.');
        } catch (DomainException $exception) {
            $this->assertStringContainsString('different webhook', $exception->getMessage());
        }
        $this->assertCount(2, $history);
    }

    public function testLiveMerchantCannotMakeAnyProviderCall(): void
    {
        $history = [];
        $this->configureQa([], $history);
        settings()->save(['billing.chapa.active_mode' => 'live']);
        try {
            app(TelegramAccessQaWebhookSetup::class)->configure();
            $this->fail('Live merchant should block QA provisioning.');
        } catch (DomainException $exception) {
            $this->assertStringContainsString('TEST mode', $exception->getMessage());
        }
        $this->assertCount(0, $history);
    }

    public function testSharedNotificationBotCannotBeConfigured(): void
    {
        $history = [];
        $this->configureQa([], $history);
        TelegramSettings::update(['enabled' => false, 'token' => '123456789:synthetic_notification_token']);
        try {
            app(TelegramAccessQaWebhookSetup::class)->configure();
            $this->fail('Shared notification bot should be rejected.');
        } catch (DomainException $exception) {
            $this->assertStringContainsString('distinct test bot', $exception->getMessage());
        }
        $this->assertCount(0, $history);
    }

    public function testProductionOriginFailsClosed(): void
    {
        $history = [];
        $this->configureQa([], $history);
        config()->set('app.url', 'https://link.et');
        $this->expectException(DomainException::class);
        $this->expectExceptionMessage('isolated QA environment');
        app(TelegramAccessQaGate::class)->assertIsolated();
    }

    private function configureQa(array $responses, array &$history): void
    {
        $this->bindTelegramResponses($responses, $history);
        config()->set('app.url', TelegramAccessQaConfiguration::ORIGIN);
        config()->set('telegram-access.qa_only', true);
        config()->set('telegram-access.bot_username', 'SyntheticAccessBot');
        config()->set('telegram-access.webhook_url', TelegramAccessQaConfiguration::ORIGIN . '/integrations/telegram-access/webhook');
        TelegramSettings::update(['enabled' => false, 'token' => '987654321:synthetic_notification_token']);
        settings()->save([
            'billing.chapa.active_mode' => 'test',
            'billing.chapa.profile.test.secret_key' => 'CHASECK_TEST-synthetic-test-only',
        ]);
    }

    private function expectedBot(): array
    {
        return ['id' => 123456789, 'is_bot' => true, 'username' => 'SyntheticAccessBot'];
    }
}
