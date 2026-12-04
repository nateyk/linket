<?php

namespace Tests\Feature;

use App\Conversations\Agent\Actions\ConversationsAssigner;
use App\Conversations\Agent\Actions\SubmitMessageAsAgent;
use App\Conversations\Agent\Notifications\Ticketing\Assigned\ConvesationAssignedNotMeNotif;
use App\Conversations\Agent\Notifications\Ticketing\ConversationCreatedNotif;
use App\Conversations\Customer\Actions\CreateTicketAsCustomer;
use App\Conversations\Events\ConversationCreated;
use App\Conversations\Events\ConversationMessageCreated;
use App\Conversations\Events\ConversationsAssignedToAgent;
use App\Conversations\Listeners\SendReplyCreatedNotif;
use App\Conversations\Listeners\SendTicketsAssignedNotif;
use App\Conversations\Agent\Notifications\Ticketing\Messages\Customer\CustomerRepliedToUnassignedConversationNotif;
use App\Conversations\Models\ConversationItem;
use App\Conversations\Events\ConversationsUpdated;
use App\Conversations\Models\Conversation;
use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Notifications\NotificationOutboxMessage;
use Common\Permissions\Models\Permission;
use Database\Seeders\SupportDefaultsSeeder;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Tests\TestCase;

class CreatorOwnedTicketNotificationIsolationTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(SupportDefaultsSeeder::class);
    }

    public function test_creator_owned_ticket_notifies_owner_but_never_platform_agents(): void
    {
        Notification::fake();
        Mail::fake();
        Event::fake([ConversationCreated::class]);

        $owner = User::factory()->create();
        $platformAgent = User::factory()->create(['type' => 'agent']);
        $customer = User::factory()->create();

        foreach ([$owner, $platformAgent] as $user) {
            $user->notificationSubscriptions()->create([
                'notif_id' => ConversationCreatedNotif::NOTIF_ID,
                'channels' => ['browser' => true],
            ]);
        }

        try {
            $conversation = (new CreateTicketAsCustomer())->execute([
                'support_owner_id' => $owner->id,
                'subject' => 'Private creator help',
                'message' => ['body' => 'My private creator support details'],
            ], $customer);
        } finally {
            ConversationsUpdated::resumeDispatching();
        }

        $this->assertSame($owner->id, $conversation->support_owner_id);
        $this->assertNull($conversation->assignee_id);
        $this->assertNull($conversation->group_id);
        $this->assertSame(Conversation::ASSIGNED_AGENT, $conversation->assigned_to);

        Notification::assertSentTo($owner, ConversationCreatedNotif::class);
        Notification::assertNotSentTo($platformAgent, ConversationCreatedNotif::class);
    }

    public function test_only_public_ticket_replies_enter_the_customers_inbox(): void
    {
        Mail::fake();
        Notification::fake();
        config()->set('broadcasting.default', 'null');
        $owner = User::factory()->create();
        $customer = User::factory()->create();
        $ticket = (new CreateTicketAsCustomer())->execute([
            'support_owner_id' => $owner->id,
            'subject' => 'An existing ticket',
            'message' => ['body' => 'Could you help with this order?'],
        ], $customer);
        ConversationsUpdated::resumeDispatching();
        $this->actingAs($owner);

        $reply = (new SubmitMessageAsAgent())->execute($ticket, ['body' => '<p>Here are the next steps.</p>']);
        (new SubmitMessageAsAgent())->execute($ticket, [
            'type' => ConversationItem::NOTE_TYPE,
            'body' => 'Private support note.',
        ]);

        $event = NotificationOutboxMessage::query()->where('event_type', NotificationEventType::CustomerTicketReply)->sole();
        $this->assertSame($reply->id, $event->aggregate_id);
        $this->assertSame(0, app(NotificationOutbox::class)->drain());
        $notice = $customer->notifications()->findOrFail($event->id);
        $this->assertSame('/hc/tickets/'.$ticket->id, $notice->data['mainAction']['action']);
        $this->assertStringNotContainsString('next steps', json_encode($notice->data));
        $this->assertFalse($owner->notifications()->whereKey($event->id)->exists());
    }

    public function test_global_creation_and_update_broadcasts_ignore_creator_owned_tickets(): void
    {
        $owner = User::factory()->create();
        $customer = User::factory()->create();

        $owned = Conversation::query()->create([
            'user_id' => $customer->id,
            'type' => 'ticket',
            'mode' => Conversation::MODE_NORMAL,
            'support_owner_id' => $owner->id,
        ]);

        $platform = Conversation::query()->create([
            'user_id' => $customer->id,
            'type' => 'ticket',
            'mode' => Conversation::MODE_NORMAL,
        ]);

        $this->assertFalse((new ConversationCreated($owned))->broadcastWhen());
        $this->assertTrue((new ConversationCreated($platform))->broadcastWhen());

        $message = new ConversationItem();
        $this->assertFalse((new ConversationMessageCreated($owned, $message))->broadcastWhen());
        $this->assertTrue((new ConversationMessageCreated($platform, $message))->broadcastWhen());
        $this->assertFalse((new ConversationsAssignedToAgent(collect([$owned])))->broadcastWhen());
        $this->assertTrue((new ConversationsAssignedToAgent(collect([$platform])))->broadcastWhen());

        $updated = new ConversationsUpdated([$owned]);
        $updated->conversationsAfterUpdate = collect([$owned]);
        $this->assertFalse($updated->broadcastWhen());

        $updated = new ConversationsUpdated([$platform]);
        $updated->conversationsAfterUpdate = collect([$platform]);
        $this->assertTrue($updated->broadcastWhen());
    }

    public function test_creator_reply_notification_is_sent_only_to_the_owner(): void
    {
        Notification::fake();
        $owner = User::factory()->create();
        $platformAgent = User::factory()->create(['type' => 'agent']);
        $customer = User::factory()->create();

        foreach ([$owner, $platformAgent] as $user) {
            $user->notificationSubscriptions()->create([
                'notif_id' => CustomerRepliedToUnassignedConversationNotif::NOTIF_ID,
                'channels' => ['browser' => true],
            ]);
        }

        $conversation = Conversation::query()->create([
            'user_id' => $customer->id,
            'type' => 'ticket',
            'support_owner_id' => $owner->id,
        ]);
        $message = $conversation->items()->create([
            'type' => 'message',
            'body' => 'Private customer reply',
            'author' => Conversation::AUTHOR_USER,
            'user_id' => $customer->id,
        ]);

        (new SendReplyCreatedNotif())->handle(
            new ConversationMessageCreated($conversation, $message),
        );

        Notification::assertSentTo($owner, CustomerRepliedToUnassignedConversationNotif::class);
        Notification::assertNotSentTo($platformAgent, CustomerRepliedToUnassignedConversationNotif::class);
    }

    public function test_platform_auto_assignment_does_not_mutate_creator_ticket(): void
    {
        $owner = User::factory()->create();
        $customer = User::factory()->create();
        $owned = Conversation::query()->create([
            'user_id' => $customer->id,
            'type' => 'ticket',
            'support_owner_id' => $owner->id,
        ]);

        $result = ConversationsAssigner::assignConversationToFirstAvailableAgent($owned);

        $this->assertSame($owned->id, $result->id);
        $this->assertNull($result->fresh()->assignee_id);
    }

    public function test_mixed_assignment_sends_only_platform_tickets_to_authorized_staff(): void
    {
        Notification::fake();
        $reviewer = User::factory()->create(['type' => 'agent']);
        $reviewer->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'conversations.update']));
        $formerReviewer = User::factory()->create(['type' => 'agent']);
        foreach ([$reviewer, $formerReviewer] as $user) {
            $user->notificationSubscriptions()->create([
                'notif_id' => ConvesationAssignedNotMeNotif::NOTIF_ID,
                'channels' => ['browser' => true],
            ]);
        }

        $customer = User::factory()->create();
        $assignee = User::factory()->create(['type' => 'agent']);
        $platform = Conversation::query()->create([
            'user_id' => $customer->id,
            'assignee_id' => $assignee->id,
            'type' => 'ticket',
        ]);
        $platform->items()->create([
            'type' => 'message',
            'body' => 'Platform ticket text',
            'author' => Conversation::AUTHOR_USER,
            'user_id' => $customer->id,
        ]);
        $owned = Conversation::query()->create([
            'user_id' => $customer->id,
            'support_owner_id' => User::factory()->create()->id,
            'type' => 'ticket',
        ]);

        (new SendTicketsAssignedNotif())->handle(
            new ConversationsAssignedToAgent(collect([$owned, $platform])),
        );

        Notification::assertSentTo(
            $reviewer,
            ConvesationAssignedNotMeNotif::class,
            fn ($notice) => str_contains(
                $notice->toArray($reviewer)['mainAction']['action'],
                "/agent/conversations/{$platform->id}?",
            ),
        );
        Notification::assertNotSentTo($formerReviewer, ConvesationAssignedNotMeNotif::class);
    }

    public function test_platform_agent_cannot_bulk_delete_creator_ticket(): void
    {
        $owner = User::factory()->create();
        $customer = User::factory()->create();
        $agent = User::factory()->create(['type' => 'agent']);
        $agent->permissions()->syncWithoutDetaching([
            Permission::query()->firstOrCreate(['name' => 'conversations.destroy'])->id,
        ]);
        $conversation = Conversation::query()->create([
            'user_id' => $customer->id,
            'type' => 'ticket',
            'support_owner_id' => $owner->id,
        ]);

        $this->withSession(['_token' => 'hc-security-test'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'hc-security-test')
            ->actingAs($agent)
            ->deleteJson("/api/v1/helpdesk/agent/conversations/{$conversation->id}")
            ->assertForbidden();

        $this->assertDatabaseHas('conversations', ['id' => $conversation->id]);
    }

    public function test_creator_cannot_route_ticket_into_platform_groups(): void
    {
        $owner = User::factory()->create();
        $customer = User::factory()->create();
        $conversation = Conversation::query()->create([
            'user_id' => $customer->id,
            'type' => 'ticket',
            'support_owner_id' => $owner->id,
        ]);

        $this->withSession(['_token' => 'hc-security-test'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'hc-security-test')
            ->actingAs($owner)
            ->postJson('/api/v1/helpdesk/agent/conversations/group/change', [
                'conversationIds' => [$conversation->id],
                'groupId' => 1,
            ])
            ->assertForbidden();
    }

    public function test_cannot_explicitly_assign_creator_ticket_to_a_platform_agent(): void
    {
        $owner = User::factory()->create();
        $platformAgent = User::factory()->create(['type' => 'agent']);
        $customer = User::factory()->create();

        $owned = Conversation::query()->create([
            'user_id' => $customer->id,
            'type' => 'ticket',
            'support_owner_id' => $owner->id,
        ]);

        $this->expectException(HttpException::class);
        ConversationsAssigner::assignConversationsToAgent([$owned], $platformAgent->id);
    }
}
