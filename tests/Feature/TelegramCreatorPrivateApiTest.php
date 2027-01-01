<?php

namespace Tests\Feature;

use App\Models\User;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\BuildsTelegramMembershipFixtures;
use Tests\Feature\Concerns\UsesStatefulTelegramApi;
use Tests\TestCase;

class TelegramCreatorPrivateApiTest extends TestCase
{
    use BuildsTelegramMembershipFixtures;
    use DatabaseTransactions;
    use UsesStatefulTelegramApi;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function testOwnerConnectsPrivateGroupWithoutDisclosingProviderIds(): void
    {
        [$owner, $workspace] = $this->ownerContext();
        $other = User::factory()->create(['email_verified_at' => now()]);
        $otherWorkspace = $other->workspaces()->first() ?? (new CreateWorkspace())->createPersonalWorkspace($other);
        DB::table('telegram_access_chats')->insert([
            'workspace_id' => $otherWorkspace->id, 'telegram_chat_id' => self::CHAT - 1,
            'chat_type' => 'channel', 'verified_at' => now(), 'telegram_owner_user_id' => 9002,
        ]);
        $history = [];
        $this->bindTelegramResponses([
            ['id' => 123456789, 'is_bot' => true],
            ['id' => self::CHAT, 'type' => 'supergroup'],
            ['user' => ['id' => 123456789, 'is_bot' => true], 'status' => 'administrator', 'can_invite_users' => true, 'can_restrict_members' => true],
            ['user' => ['id' => 1200, 'is_bot' => false], 'status' => 'creator'],
        ], $history);
        $this->stateful()->actingAs($owner)->getJson('/api/v1/telegram-access/chats')
            ->assertOk()->assertExactJson(['chats' => []]);
        $response = $this->postJson('/api/v1/telegram-access/chats/connect', ['telegram_chat_id' => (string) self::CHAT])
            ->assertCreated();
        $id = $response->json('id');
        $this->assertDatabaseHas('telegram_access_chats', [
            'id' => $id, 'workspace_id' => $workspace->id, 'telegram_chat_id' => self::CHAT,
            'telegram_owner_user_id' => 1200, 'chat_type' => 'supergroup',
        ]);
        $list = $this->getJson('/api/v1/telegram-access/chats')->assertOk()
            ->assertJsonCount(1, 'chats')->assertJsonPath('chats.0.id', $id)
            ->assertJsonPath('chats.0.chat_type', 'supergroup');
        $this->assertStringNotContainsString('telegram_chat_id', $list->getContent());
        $this->assertStringNotContainsString('telegram_owner_user_id', $list->getContent());
        $this->assertStringNotContainsString((string) self::CHAT, $list->getContent());
        $this->assertStringContainsString('no-store', $list->headers->get('Cache-Control'));
        $this->assertCount(4, $history);
    }

    public function testCreatorRejectsInvalidOrPublicChatAndDisabledMembership(): void
    {
        [$owner, $workspace] = $this->ownerContext();
        $history = [];
        $this->bindTelegramResponses([
            ['id' => 123456789, 'is_bot' => true],
            ['id' => self::CHAT, 'type' => 'channel', 'username' => 'PublicExample'],
        ], $history);
        $path = '/api/v1/telegram-access/chats/connect';
        $this->stateful()->actingAs($owner)->postJson($path, ['telegram_chat_id' => 12])->assertUnprocessable();
        $this->postJson($path, ['telegram_chat_id' => self::CHAT])->assertUnprocessable()
            ->assertJsonValidationErrors('telegram_chat_id');
        $this->assertDatabaseMissing('telegram_access_chats', ['workspace_id' => $workspace->id]);
        $this->assertCount(2, $history);
        config()->set('telegram-access.membership_enabled', false);
        $this->postJson($path, ['telegram_chat_id' => self::CHAT])->assertStatus(503);
        $this->assertCount(2, $history);
    }

    public function testIdentityFailureNeverCreatesAnIdentity(): void
    {
        $buyer = User::factory()->create(['email_verified_at' => now()]);
        $history = [];
        $this->bindTelegramResponses([['id' => 123456789, 'is_bot' => true, 'username' => 'OtherBot']], $history);
        config()->set('telegram-access.ui_enabled', true);
        config()->set('telegram-access.bot_username', 'ExpectedAccessBot');
        $this->stateful()->actingAs($buyer)->postJson('/api/v1/telegram-access/identity/start')
            ->assertUnprocessable()->assertJsonValidationErrors('telegram');
        $this->postJson('/api/v1/telegram-access/identity/confirm', ['challenge_id' => (string) Str::uuid(), 'code' => '123456'])
            ->assertUnprocessable()->assertJsonValidationErrors('code');
        $this->assertDatabaseMissing('telegram_access_identities', ['user_id' => $buyer->id]);
        $this->assertCount(1, $history);
    }

    private function ownerContext(): array
    {
        $owner = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $owner->workspaces()->first() ?? (new CreateWorkspace())->createPersonalWorkspace($owner);
        ActiveWorkspace::clearCache();
        DB::table('telegram_access_identities')->insert([
            'user_id' => $owner->id, 'telegram_user_id' => 1200, 'confirmed_at' => now(),
        ]);
        config()->set('telegram-access.ui_enabled', true);

        return [$owner, $workspace];
    }
}
