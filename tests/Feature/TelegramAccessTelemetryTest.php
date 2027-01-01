<?php

namespace Tests\Feature;

use App\TelegramAccess\TelegramAccessTelemetry;
use Sentry\Event;
use Sentry\Severity;
use Tests\TestCase;

class TelegramAccessTelemetryTest extends TestCase
{
    public function testPrivateWebhookReportsOnlyAllowlistedErrorMetadata(): void
    {
        $event = Event::createEvent()
            ->setRequest([
                'url' => 'https://example.test/integrations/telegram-access/webhook',
                'headers' => ['X-Telegram-Bot-Api-Secret-Token' => 'synthetic-secret'],
                'data' => ['chat_id' => -1001234567890],
            ])
            ->setMessage('synthetic-secret')
            ->setExtra(['private' => 'synthetic-secret'])
            ->setTags(['private' => 'synthetic-secret'])
            ->setContext('private', ['challenge' => '123456'])
            ->setRelease('sha-test')
            ->setEnvironment('testing')
            ->setLevel(Severity::error());

        $safe = TelegramAccessTelemetry::error($event);

        $this->assertNotSame($event, $safe);
        $this->assertSame($event->getId(), $safe->getId());
        $this->assertSame('sha-test', $safe->getRelease());
        $this->assertSame('testing', $safe->getEnvironment());
        $this->assertSame('telegram-access.webhook', $safe->getTransaction());
        $this->assertSame($event->getLevel(), $safe->getLevel());
        $this->assertSame(['telegram-access-private-operation', 'telegram-access.webhook'], $safe->getFingerprint());
        $this->assertSame([], $safe->getRequest());
        $this->assertSame([], $safe->getExtra());
        $this->assertArrayNotHasKey('private', $safe->getContexts());
        $this->assertSame(['telegram_access_privacy' => 'redacted'], $safe->getTags());
        $this->assertStringNotContainsString('synthetic-secret', $safe->getMessage());
    }

    public function testPrivateTransactionRetainsOnlySafeTraceAndTiming(): void
    {
        $trace = ['trace_id' => str_repeat('a', 32), 'span_id' => str_repeat('b', 16),
            'parent_span_id' => str_repeat('c', 16)];
        $event = Event::createTransaction()
            ->setTransaction('POST /api/v1/telegram-access/identity/confirm')
            ->setContext('trace', $trace + ['description' => 'synthetic-code'])
            ->setStartTimestamp(123.0)->setTimestamp(124.0)
            ->setExtra(['secret' => 'synthetic-code']);
        $safe = TelegramAccessTelemetry::transaction($event);

        $this->assertNotNull($safe);
        $this->assertSame($event->getId(), $safe->getId());
        $this->assertSame('telegram-access.private-api', $safe->getTransaction());
        $this->assertEquals($trace + ['op' => 'telegram.access'], $safe->getContexts()['trace']);
        $this->assertSame(123.0, $safe->getStartTimestamp());
        $this->assertSame(124.0, $safe->getTimestamp());
        $this->assertSame([], $safe->getSpans());
        $this->assertSame([], $safe->getExtra());
    }

    public function testMalformedTraceIsDroppedAndDedicatedCommandIsRedacted(): void
    {
        $event = Event::createTransaction()->setTransaction('artisan telegram-access:drain');
        $this->assertNull(TelegramAccessTelemetry::transaction($event));

        $event->setContext('trace', ['trace_id' => str_repeat('a', 32), 'span_id' => 'private-data']);
        $this->assertNull(TelegramAccessTelemetry::transaction($event));

        $event->setContext('trace', ['trace_id' => str_repeat('a', 32), 'span_id' => str_repeat('b', 16),
            'parent_span_id' => 'private-parent']);
        $safe = TelegramAccessTelemetry::transaction($event);
        $this->assertNotNull($safe);
        $this->assertArrayNotHasKey('parent_span_id', $safe->getContexts()['trace']);

        $error = Event::createEvent()->setTransaction('telegram-access:configure-qa-webhook');
        $this->assertSame('telegram-access.command', TelegramAccessTelemetry::error($error)->getTransaction());
    }

    public function testUnrelatedTelemetryIsUnchangedAndCallbacksAreSerializable(): void
    {
        $error = Event::createEvent()->setTransaction('GET /api/v1/items');
        $transaction = Event::createTransaction()->setTransaction('GET /login');
        $this->assertSame($error, TelegramAccessTelemetry::error($error));
        $this->assertSame($transaction, TelegramAccessTelemetry::transaction($transaction));
        $this->assertSame([TelegramAccessTelemetry::class, 'error'], config('sentry.before_send'));
        $this->assertSame([TelegramAccessTelemetry::class, 'transaction'], config('sentry.before_send_transaction'));
    }
}
