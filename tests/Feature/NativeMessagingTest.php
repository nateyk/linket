<?php

use App\Models\User;
use App\Messaging\Events\MessagingMessageCreated;
use App\Messaging\Notifications\MessagingMessageReceivedNotification;
use App\Stores\Models\Store;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Event;

uses(DatabaseTransactions::class);

beforeEach(function (): void {
    $this->withSession(['_token' => 'messaging-test-token'])
        ->withHeader('Referer', config('app.url'))
        ->withHeader('X-CSRF-TOKEN', 'messaging-test-token');
});

function messagingStore(User $creator, array $attributes = []): Store
{
    $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);

    return Store::factory()->create([
        'workspace_id' => $workspace->id,
        'user_id' => $creator->id,
        ...$attributes,
    ]);
}

test('a customer can start a conversation and duplicate client ids are idempotent', function () {
    config()->set('app.native_messaging_integrated', true);
    config()->set('app.notifications_integrated', true);
    config()->set('app.websockets_integrated', false);
    config()->set('broadcasting.default', 'log');
    Event::fake([MessagingMessageCreated::class]);
    $creator = User::factory()->create();
    $customer = User::factory()->create();
    $store = messagingStore($creator);

    $this->actingAs($customer)
        ->postJson('/api/v1/messaging/conversations', ['store_id' => $store->id])
        ->assertCreated()
        ->assertJsonPath('data.store.id', $store->id);

    $conversationId = (int) $this->getJson('/api/v1/messaging/conversations')
        ->assertOk()
        ->json('data.0.id');

    $payload = ['body' => 'Hello from the customer.', 'client_id' => '11111111-1111-4111-8111-111111111111'];
    $this->postJson("/api/v1/messaging/conversations/{$conversationId}/messages", $payload)
        ->assertCreated()
        ->assertJsonPath('data.body', $payload['body']);
    $this->postJson("/api/v1/messaging/conversations/{$conversationId}/messages", $payload)
        ->assertOk();

    $this->assertDatabaseCount('messaging_messages', 1);
    $this->assertDatabaseHas('messaging_conversations', [
        'id' => $conversationId,
        'creator_unread_count' => 1,
    ]);
    Event::assertNotDispatched(MessagingMessageCreated::class);
    $this->assertDatabaseHas('notifications', [
        'notifiable_id' => $creator->id,
        'type' => MessagingMessageReceivedNotification::class,
    ]);
});
test('a creator can reply, read state is scoped by role, and another user cannot access the thread', function () {
    config()->set('app.native_messaging_integrated', true);
    $creator = User::factory()->create();
    $otherCreator = User::factory()->create();
    $customer = User::factory()->create();
    $otherCustomer = User::factory()->create();
    $store = messagingStore($creator);
    messagingStore($otherCreator);

    $this->actingAs($customer)
        ->postJson('/api/v1/messaging/conversations', ['store_id' => $store->id])
        ->assertCreated();
    $conversationId = (int) $this->getJson('/api/v1/messaging/conversations')->assertOk()->json('data.0.id');
    $this->postJson("/api/v1/messaging/conversations/{$conversationId}/messages", [
        'body' => 'Can you help?',
        'client_id' => '22222222-2222-4222-8222-222222222222',
    ])->assertCreated();

    $this->actingAs($otherCustomer)
        ->getJson("/api/v1/messaging/conversations/{$conversationId}")
        ->assertNotFound();
    $this->actingAs($otherCreator)
        ->getJson("/api/v1/messaging/conversations/{$conversationId}")
        ->assertNotFound();

    $this->actingAs($creator)
        ->postJson("/api/v1/messaging/conversations/{$conversationId}/messages", [
            'body' => 'Absolutely.',
            'client_id' => '33333333-3333-4333-8333-333333333333',
        ])
        ->assertCreated();

    $this->getJson('/api/v1/messaging/unread-count')
        ->assertOk()
        ->assertJsonPath('count', 1);
    $this->postJson("/api/v1/messaging/conversations/{$conversationId}/read")->assertNoContent();
    $this->getJson('/api/v1/messaging/unread-count')->assertJsonPath('count', 0);
});

test('guests cannot inspect or create authenticated conversations', function () {
    config()->set('app.native_messaging_integrated', true);
    $creator = User::factory()->create();
    $store = messagingStore($creator);

    $this->getJson('/api/v1/messaging/conversations')->assertUnauthorized();
    $this->postJson('/api/v1/messaging/conversations', ['store_id' => $store->id])
        ->assertUnauthorized();
});

test('messaging respects the rollout flag and creator opt out', function () {
    $creator = User::factory()->create();
    $customer = User::factory()->create();
    $store = messagingStore($creator, [
        'profile_config' => ['allow_customer_messages' => false],
    ]);

    config()->set('app.native_messaging_integrated', false);
    $this->actingAs($customer)
        ->postJson('/api/v1/messaging/conversations', ['store_id' => $store->id])
        ->assertNotFound();

    config()->set('app.native_messaging_integrated', true);
    $this->postJson('/api/v1/messaging/conversations', ['store_id' => $store->id])
        ->assertUnprocessable();
});

