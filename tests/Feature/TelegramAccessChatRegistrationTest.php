<?php

namespace Tests\Feature;

use App\Models\User;
use App\TelegramAccess\Bot\TelegramAccessBotReader;
use App\TelegramAccess\Bot\TelegramAccessChatRegistration;
use App\TelegramAccess\Bot\TelegramChatVerifier;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Models\Workspace;
use DomainException;
use GuzzleHttp\Client;
use GuzzleHttp\Handler\MockHandler;
use GuzzleHttp\Psr7\Response;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class TelegramAccessChatRegistrationTest extends TestCase
{
    use DatabaseTransactions;

    public function testVerifiedOwnerCanConnectAndReconnectExactPrivateChat(): void
    {
        [$owner, $workspace] = $this->owner();
        $registration = $this->registration(1200);
        $chatId = $registration->connect($owner->id, $workspace->id, -1001234567890);
        $this->assertDatabaseHas('telegram_access_chats', [
            'id' => $chatId, 'workspace_id' => $workspace->id, 'telegram_chat_id' => -1001234567890,
            'telegram_owner_user_id' => 1200, 'chat_type' => 'channel', 'disconnected_at' => null,
        ]);
        $this->assertSame($chatId, $this->registration(1200)->connect($owner->id, $workspace->id, -1001234567890));
        $this->assertSame(1, DB::table('telegram_access_chats')->where('telegram_chat_id', -1001234567890)->count());
    }

    public function testOtherWorkspaceCannotTakeOverAlreadyConnectedChat(): void
    {
        [$owner, $workspace] = $this->owner();
        $this->registration(1200)->connect($owner->id, $workspace->id, -1001234567890);
        [$other, $otherWorkspace] = $this->owner(1201);
        $this->expectException(DomainException::class);
        try {
            $this->registration(1201)->connect($other->id, $otherWorkspace->id, -1001234567890);
        } finally {
            $this->assertDatabaseHas('telegram_access_chats', ['telegram_chat_id' => -1001234567890, 'workspace_id' => $workspace->id]);
        }
    }

    public function testOwnershipChangeDuringTelegramReadCannotClaimChat(): void
    {
        [$owner, $workspace] = $this->owner();
        $other = User::factory()->create();
        $registration = $this->registration(1200, fn () => Workspace::query()->whereKey($workspace->id)->update(['owner_id' => $other->id]));
        $this->expectException(DomainException::class);
        try {
            $registration->connect($owner->id, $workspace->id, -1001234567890);
        } finally {
            $this->assertDatabaseMissing('telegram_access_chats', ['telegram_chat_id' => -1001234567890]);
        }
    }

    private function owner(int $telegramId = 1200): array
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $user->workspaces()->first() ?? (new CreateWorkspace())->createPersonalWorkspace($user);
        DB::table('telegram_access_identities')->insert([
            'user_id' => $user->id, 'telegram_user_id' => $telegramId, 'confirmed_at' => now(),
        ]);

        return [$user, $workspace];
    }

    private function registration(int $ownerId, ?\Closure $duringVerification = null): TelegramAccessChatRegistration
    {
        config()->set('telegram-access.bot_token', '123456789:synthetic_token_for_tests_only');
        $results = [
            ['id' => 123456789, 'is_bot' => true],
            ['id' => -1001234567890, 'type' => 'channel'],
            ['user' => ['id' => 123456789, 'is_bot' => true], 'status' => 'administrator', 'can_invite_users' => true, 'can_restrict_members' => true],
            ['user' => ['id' => $ownerId, 'is_bot' => false], 'status' => 'creator'],
        ];
        $responses = array_map(fn ($result) => new Response(200, [], json_encode(['ok' => true, 'result' => $result], JSON_THROW_ON_ERROR)), $results);
        if ($duringVerification) {
            $last = $responses[3];
            $responses[3] = function () use ($duringVerification, $last) {
                $duringVerification();

                return $last;
            };
        }

        return new TelegramAccessChatRegistration(new TelegramChatVerifier(
            new TelegramAccessBotReader(new Client(['handler' => new MockHandler($responses)])),
        ));
    }
}
