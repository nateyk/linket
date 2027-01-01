<?php

namespace Tests\Unit;

use App\TelegramAccess\Bot\TelegramAccessBotReader;
use App\TelegramAccess\Bot\TelegramChatVerifier;
use DomainException;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\HandlerStack;
use GuzzleHttp\Middleware;
use GuzzleHttp\Psr7\Response;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class TelegramAccessBotVerificationTest extends TestCase
{
    private const TOKEN = '123456789:synthetic_token_for_tests_only';
    private const CHAT = -1001234567890;
    private const OWNER = 1200;

    public function testDedicatedBotProvesPrivateChatOwnerAndMembershipRights(): void
    {
        $history = [];
        $verifier = $this->verifier($this->evidence(), $history);
        $evidence = $verifier->verifyPrivateOwnedChat(self::CHAT, self::OWNER);
        $this->assertSame(self::CHAT, $evidence->chatId);
        $this->assertSame(self::OWNER, $evidence->ownerTelegramId);
        $this->assertSame('channel', $evidence->chatType);
        $this->assertCount(4, $history);
        $this->assertSame(
            ['/getMe', '/getChat', '/getChatMember', '/getChatMember'],
            array_map(fn ($entry) => substr((string) $entry['request']->getUri()->getPath(), strlen('/bot' . self::TOKEN)), $history),
        );
        $this->assertSame(['chat_id' => self::CHAT, 'user_id' => self::OWNER], json_decode((string) $history[3]['request']->getBody(), true));
    }

    #[DataProvider('rejectedEvidence')]
    public function testInvalidProviderEvidenceNeverRegistersAccess(int $index, array $overrides): void
    {
        $evidence = $this->evidence();
        $evidence[$index] = array_replace($evidence[$index], $overrides);
        $history = [];
        $this->expectException(DomainException::class);
        $this->verifier($evidence, $history)->verifyPrivateOwnedChat(self::CHAT, self::OWNER);
    }

    public static function rejectedEvidence(): array
    {
        return [
            'wrong bot' => [0, ['is_bot' => false]],
            'wrong chat' => [1, ['id' => -99999]],
            'public username' => [1, ['username' => 'publicchannel']],
            'additional public username' => [1, ['active_usernames' => ['publicchannel']]],
            'unsupported chat type' => [1, ['type' => 'private']],
            'not administrator' => [2, ['status' => 'member']],
            'cannot invite' => [2, ['can_invite_users' => false]],
            'cannot restrict' => [2, ['can_restrict_members' => false]],
            'different bot numeric ID' => [2, ['user' => ['id' => 999, 'is_bot' => true]]],
            'different owner numeric ID' => [3, ['user' => ['id' => 999, 'is_bot' => false]]],
            'creator only, not ordinary admin' => [3, ['status' => 'administrator']],
        ];
    }

    public function testUnconfiguredBotDoesNotUseNotificationCredentials(): void
    {
        config()->set('telegram-access.bot_token', null);
        config()->set('services.telegram.token', self::TOKEN);
        $reader = new TelegramAccessBotReader(new Client(['handler' => new MockHandler([])]));
        $this->expectExceptionMessage('Telegram access bot is not configured.');
        $reader->identity();
    }

    public function testProviderErrorCannotExposeBotTokenOrPrivateInviteLink(): void
    {
        config()->set('telegram-access.bot_token', self::TOKEN);
        $body = json_encode(['ok' => false, 'description' => self::TOKEN . ' https://t.me/+private-secret'], JSON_THROW_ON_ERROR);
        $reader = new TelegramAccessBotReader(new Client(['handler' => new MockHandler([new Response(403, [], $body)])]));
        try {
            $reader->identity();
            $this->fail('Provider denial must fail closed.');
        } catch (DomainException $exception) {
            $this->assertSame('Telegram access bot could not verify the request.', $exception->getMessage());
            $this->assertNull($exception->getPrevious());
        }
    }

    private function evidence(): array
    {
        return [
            ['id' => 123456789, 'is_bot' => true],
            ['id' => self::CHAT, 'type' => 'channel'],
            ['user' => ['id' => 123456789, 'is_bot' => true], 'status' => 'administrator', 'can_invite_users' => true, 'can_restrict_members' => true],
            ['user' => ['id' => self::OWNER, 'is_bot' => false], 'status' => 'creator'],
        ];
    }

    private function verifier(array $results, array &$history): TelegramChatVerifier
    {
        config()->set('telegram-access.bot_token', self::TOKEN);
        $responses = array_map(fn ($result) => new Response(200, [], json_encode(['ok' => true, 'result' => $result], JSON_THROW_ON_ERROR)), $results);
        $stack = HandlerStack::create(new MockHandler($responses));
        $stack->push(Middleware::history($history));

        return new TelegramChatVerifier(new TelegramAccessBotReader(new Client(['handler' => $stack])));
    }
}
