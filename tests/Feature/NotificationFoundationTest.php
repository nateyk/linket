<?php

namespace Tests\Feature;

use App\Kyc\Models\KycVerification;
use App\Kyc\Notifications\KycPendingAdminNotification;
use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Notifications\NotificationOutboxMessage;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Str;
use RuntimeException;
use Tests\TestCase;

class NotificationFoundationTest extends TestCase
{
    use DatabaseTransactions;

    public function test_mark_as_read_requires_selection_and_scopes_updates_to_the_user(): void
    {
        $user = User::factory()->create();
        $owned = $this->notificationFor($user);
        $foreign = $this->notificationFor(User::factory()->create());
        $this->stateful()->actingAs($user);
        $endpoint = '/api/v1/notifications/mark-as-read';

        $this->postJson($endpoint, ['markAllAsUnread' => false])->assertUnprocessable();
        $this->postJson($endpoint, ['ids' => []])->assertUnprocessable();
        $this->postJson($endpoint, ['ids' => [$foreign->id]])->assertJsonPath('unreadCount', 1);
        $this->assertNull($owned->fresh()->read_at);

        $this->postJson($endpoint, ['markAllAsUnread' => true])->assertJsonPath('unreadCount', 0);
        $this->assertNull($foreign->fresh()->read_at);
    }

    public function test_unread_count_and_inbox_cursor_are_scoped_and_stable_when_new_notifications_arrive(): void
    {
        $user = User::factory()->create();
        $first = $this->notificationFor($user);
        $first->forceFill(['created_at' => now()->subMinutes(2)])->save();
        $second = $this->notificationFor($user);
        $second->forceFill(['created_at' => now()->subMinute()])->save();
        $read = $this->notificationFor($user);
        $read->markAsRead();
        $this->notificationFor(User::factory()->create());

        $this->stateful()->actingAs($user);
        $this->getJson('/api/v1/notifications/unread-count')->assertOk()->assertJsonPath('unreadCount', 2);
        $page = $this->getJson('/api/v1/notifications?filter=unread&cursor=start&perPage=1')
            ->assertOk()->assertJsonPath('data.0.id', $second->id);
        $this->notificationFor($user);
        $this->getJson($page->json('links.next'))->assertOk()->assertJsonPath('data.0.id', $first->id);

        $this->postJson('/api/v1/notifications/mark-as-read', ['ids' => [$second->id]])
            ->assertOk()->assertJsonPath('unreadCount', 2);
        $this->getJson('/api/v1/notifications/unread-count')->assertOk()->assertJsonPath('unreadCount', 2);
    }

    public function test_subscription_updates_reject_unknown_channels_ids_and_unauthorized_users(): void
    {
        config(['app.workspaces_integrated' => false]);
        $agent = User::factory()->create(['type' => 'agent']);
        $agent->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'conversations.update']));
        $endpoint = '/api/v1/notifications/subscriptions';
        $this->stateful()->actingAs($agent);

        $this->putJson($endpoint, ['selections' => [
            ['notif_id' => '01', 'channels' => ['browser' => false]],
            ['notif_id' => '02', 'channels' => ['telegram' => true]],
        ]])->assertUnprocessable();
        $this->assertFalse($agent->notificationSubscriptions()->exists());

        $this->putJson($endpoint, ['selections' => [
            ['notif_id' => '01', 'channels' => ['browser' => 'true']],
        ]])->assertUnprocessable();

        foreach (['W01', 'other'] as $id) {
            $this->putJson($endpoint, ['selections' => [
                ['notif_id' => $id, 'channels' => ['browser' => true]],
            ]])->assertForbidden();
        }

        $this->putJson($endpoint, ['selections' => [
            ['notif_id' => '01', 'channels' => ['browser' => true, 'email' => false]],
        ]])->assertNoContent();

        $agent->permissions()->detach();
        $this->actingAs($agent->fresh())->getJson($endpoint)->assertJsonPath('user_selections', []);
        $this->putJson($endpoint, ['selections' => [
            ['notif_id' => '01', 'channels' => ['email' => true]],
        ]])->assertForbidden();
    }

    public function test_legacy_review_payloads_hide_document_numbers_on_read(): void
    {
        $user = User::factory()->create();
        $notification = $this->notificationFor($user, [
            ['content' => 'Review requested', 'type' => 'primary'],
            ['content' => 'National ID · SYNTHETIC-ID', 'type' => 'secondary'],
        ]);

        $this->stateful()->actingAs($user)->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('data.0.id', $notification->id)
            ->assertJsonCount(1, 'data.0.data.lines')
            ->assertDontSee('SYNTHETIC-ID');
    }

    public function test_outbox_rolls_back_and_rechecks_recipient_access_before_delivery(): void
    {
        [$verification, $reviewer] = $this->pendingReview();
        $outbox = app(NotificationOutbox::class);

        DB::beginTransaction();
        $outbox->record(NotificationEventType::KycReviewRequested, $verification->id, $reviewer->id);
        DB::rollBack();
        $this->assertDatabaseMissing('notification_outbox', ['aggregate_id' => $verification->id]);

        $outbox->record(NotificationEventType::KycReviewRequested, $verification->id, $reviewer->id);
        $outbox->record(NotificationEventType::KycReviewRequested, $verification->id, $reviewer->id);
        $message = NotificationOutboxMessage::query()->where('aggregate_id', $verification->id)->sole();

        $reviewer->permissions()->detach();
        $this->assertSame(0, $outbox->drain());
        $this->assertSame('skipped', $message->fresh()->outcome);
        $this->assertFalse($reviewer->notifications()->exists());
    }

    public function test_failed_delivery_is_retried_without_duplicate_inbox_rows(): void
    {
        [$verification, $reviewer] = $this->pendingReview();
        $outbox = app(NotificationOutbox::class);
        $outbox->record(NotificationEventType::KycReviewRequested, $verification->id, $reviewer->id);
        $message = NotificationOutboxMessage::query()->where('aggregate_id', $verification->id)->sole();
        $fail = true;
        Event::listen('eloquent.creating: '.DatabaseNotification::class, function () use (&$fail) {
            if ($fail) {
                throw new RuntimeException('Synthetic inbox delivery failure');
            }
        });

        $this->artisan('notifications:drain-outbox')->assertFailed();
        $this->assertNull($message->fresh()->processed_at);
        $this->assertFalse($reviewer->notifications()->exists());
        $this->assertSame(1, $message->fresh()->attempts);

        $fail = false;
        $this->travel(2)->minutes();
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $this->assertSame('delivered', $message->fresh()->outcome);
        $this->assertSame($message->id, $reviewer->notifications()->sole()->id);
    }

    private function pendingReview(): array
    {
        $reviewer = User::factory()->create();
        $reviewer->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin.access']));
        $verification = KycVerification::query()->create([
            'user_id' => User::factory()->create()->id,
            'document_type' => KycVerification::DOCUMENT_TYPE_PASSPORT,
            'document_number' => 'SYNTHETIC-ID',
            'documents' => [],
            'status' => KycVerification::STATUS_PENDING,
        ]);

        return [$verification, $reviewer];
    }

    private function notificationFor(User $user, array $lines = []): DatabaseNotification
    {
        return $user->notifications()->create([
            'id' => Str::uuid()->toString(),
            'type' => KycPendingAdminNotification::class,
            'data' => ['lines' => $lines],
        ]);
    }

    private function stateful(): static
    {
        return $this
            ->withSession(['_token' => 'test-csrf-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'test-csrf-token');
    }
}
