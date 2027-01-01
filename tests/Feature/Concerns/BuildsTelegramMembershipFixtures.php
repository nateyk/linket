<?php

namespace Tests\Feature\Concerns;

use App\TelegramAccess\Bot\TelegramAccessBotReader;
use App\TelegramAccess\Bot\TelegramAccessBotTransport;
use App\TelegramAccess\Bot\TelegramChatHealth;
use App\TelegramAccess\TelegramAccessGrantService;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Response;
use Illuminate\Support\Facades\DB;

trait BuildsTelegramMembershipFixtures
{
    use BuildsTelegramCommerceFixtures;

    private const CHAT = -1009876543210;
    private const TELEGRAM_BUYER = 2001;
    private const INVITE = 'https://t.me/+syntheticPrivateInvite';
    private const SECRET = 'synthetic_telegram_access_webhook_secret_only';

    private function activeMembershipOffer(): array
    {
        [$product, $buyer, $chatId] = $this->telegramOffer();
        DB::table('telegram_access_chats')->where('id', $chatId)->update(['telegram_owner_user_id' => 1200]);
        DB::table('telegram_access_identities')->insert([
            'user_id' => $buyer->id, 'telegram_user_id' => self::TELEGRAM_BUYER, 'confirmed_at' => now(),
        ]);
        $order = $this->syntheticPlatformOrder($product, $buyer);
        $grants = app(TelegramAccessGrantService::class);
        $grants->snapshotForOrder($order->id);
        $order->update(['status' => 'paid', 'paid_at' => now()]);
        $grant = $grants->activateForOrder($order->id);

        return [$product, $buyer, $chatId, $grant];
    }

    private function bindTelegramResponses(array $results, array &$history, bool $verifyChatHealth = false): void
    {
        config()->set('telegram-access.bot_token', '123456789:synthetic_token_for_tests_only');
        config()->set('telegram-access.membership_enabled', true);
        config()->set('telegram-access.webhook_enabled', true);
        config()->set('telegram-access.webhook_secret', self::SECRET);
        $responses = array_map(fn ($result) => $result instanceof Response || is_callable($result)
            ? $result
            : new Response(200, [], json_encode(['ok' => true, 'result' => $result], JSON_THROW_ON_ERROR)), $results);
        $stack = HandlerStack::create(new MockHandler($responses));
        $stack->push(Middleware::history($history));
        $client = new Client(['handler' => $stack]);
        if (!$verifyChatHealth) {
            $health = \Mockery::mock(TelegramChatHealth::class);
            $health->shouldReceive('verify')->andReturnNull();
            $health->shouldReceive('assertWebhookReadyForRemoval')->andReturnNull();
            $this->app->instance(TelegramChatHealth::class, $health);
        }
        $this->app->instance(TelegramAccessBotReader::class, new TelegramAccessBotReader($client));
        $this->app->instance(TelegramAccessBotTransport::class, new TelegramAccessBotTransport($client));
    }

    private function presence(string $status): array
    {
        return ['status' => $status, 'user' => ['id' => self::TELEGRAM_BUYER, 'is_bot' => false]];
    }

    private function inviteResponse(): array
    {
        return [
            'invite_link' => self::INVITE, 'creates_join_request' => true, 'is_revoked' => false,
            'expire_date' => now()->addMinutes(10)->startOfSecond()->timestamp,
        ];
    }

    private function memberEvent(int $updateId, string $old = 'left', string $new = 'member', bool $byBot = true): array
    {
        return ['update_id' => $updateId, 'chat_member' => [
            'date' => now()->timestamp,
            'chat' => ['id' => self::CHAT, 'type' => 'channel'],
            'from' => ['id' => $byBot ? 123456789 : 1200, 'is_bot' => $byBot],
            'old_chat_member' => $this->presence($old), 'new_chat_member' => $this->presence($new),
        ]];
    }

    private function recordSyntheticManagedEvidence(int $memberId): void
    {
        config()->set('telegram-access.bot_token', '123456789:synthetic_token_for_tests_only');
        DB::table('telegram_access_memberships')->where('id', $memberId)->update(['approval_request_update_id' => 100, 'approval_requested_at' => now()]);
        $payload = $this->memberEvent(101);
        app(\App\TelegramAccess\Membership\TelegramMemberEventRecorder::class)->record($payload['update_id'], $payload['chat_member']);
    }

    private function joinRequest(int $userId = self::TELEGRAM_BUYER): array
    {
        return [
            'chat' => ['id' => self::CHAT, 'type' => 'channel'],
            'from' => ['id' => $userId, 'is_bot' => false],
            'invite_link' => ['invite_link' => self::INVITE, 'creates_join_request' => true],
        ];
    }
}
