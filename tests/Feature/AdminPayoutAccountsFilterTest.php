<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\AdminActionNotification;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutboxMessage;
use App\Storefront\ChapaPayoutService;
use App\Storefront\Models\DigitalProductPayoutMethod;
use App\Storefront\Models\DigitalProductWithdrawalMethod;
use App\Storefront\Models\PayoutAccountTransition;
use Common\Permissions\Models\Permission;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Contracts\Broadcasting\Broadcaster;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Broadcast;
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminPayoutAccountsFilterTest extends TestCase
{
    use DatabaseTransactions;

    public function test_admin_index_filters_by_status_and_search_server_side(): void
    {
        $pendingCreator = $this->createUser('Pending Creator', 'pending-creator@example.test');
        $activeCreator = $this->createUser('Active Creator', 'active-creator@example.test');
        $rejectedCreator = $this->createUser('Rejected Creator', 'rejected-creator@example.test');

        $pendingWorkspace = app(CreateWorkspace::class)->createPersonalWorkspace($pendingCreator);
        $activeWorkspace = app(CreateWorkspace::class)->createPersonalWorkspace($activeCreator);
        $rejectedWorkspace = app(CreateWorkspace::class)->createPersonalWorkspace($rejectedCreator);

        $pending = $this->createPayoutMethod(
            $pendingCreator,
            $pendingWorkspace->id,
            DigitalProductPayoutMethod::STATUS_PENDING,
            'Awash pending wallet',
        );
        $this->createPayoutMethod(
            $activeCreator,
            $activeWorkspace->id,
            DigitalProductPayoutMethod::STATUS_ACTIVE,
            'CBE active wallet',
        );
        $this->createPayoutMethod(
            $rejectedCreator,
            $rejectedWorkspace->id,
            DigitalProductPayoutMethod::STATUS_REJECTED,
            'BOA rejected wallet',
        );

        $admin = $this->createAdmin();

        $pendingResponse = $this->stateful()
            ->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/financial/payout-accounts?status=pending')
            ->assertOk();

        $pendingIds = collect($pendingResponse->json('data'))->pluck('id')->all();
        $this->assertSame([$pending->id], $pendingIds);

        $searchResponse = $this->stateful()
            ->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/financial/payout-accounts?search=pending-creator@example.test')
            ->assertOk();

        $searchIds = collect($searchResponse->json('data'))->pluck('id')->all();
        $this->assertSame([$pending->id], $searchIds);

        $combinedResponse = $this->stateful()
            ->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/financial/payout-accounts?status=active&search=CBE')
            ->assertOk();

        $combinedIds = collect($combinedResponse->json('data'))->pluck('id')->all();
        $this->assertCount(1, $combinedIds);
        $this->assertNotSame($pending->id, $combinedIds[0]);
    }

    public function test_payout_account_lifecycle_routes_private_notifications_and_rejects_stale_reviews(): void
    {
        $owner = $this->createUser();
        $admin = $this->createAdmin();
        $this->mock(ChapaPayoutService::class)->shouldReceive('availableBankOptions')
            ->andReturn([['code' => 'telebirr']]);
        DigitalProductWithdrawalMethod::query()->updateOrCreate(['code' => 'telebirr'], [
            'name' => 'Telebirr',
            'destination_label' => 'Mobile number',
            'is_active' => true,
        ]);
        $payload = [
            'type' => 'telebirr',
            'bank_code' => 'telebirr',
            'account_holder' => $owner->name,
            'destination' => '0911223344',
        ];
        $creatorApi = '/api/v1/items/payout-methods';
        $this->stateful()->actingAs($owner, 'sanctum');
        $id = $this->postJson($creatorApi, $payload)->assertCreated()->json('data.id');
        $account = DigitalProductPayoutMethod::query()->findOrFail($id);
        $initialVersion = $account->review_version;

        $creatorApi .= "/{$id}";
        $reviewApi = "/api/v1/admin/financial/payout-accounts/{$id}/review";
        $this->putJson($creatorApi, $payload)->assertOk();
        $this->assertSame($initialVersion, $account->fresh()->review_version);
        $this->putJson($creatorApi, [...$payload, 'destination' => '0911223355'])->assertOk();
        $currentVersion = $account->fresh()->review_version;
        $this->assertGreaterThan($initialVersion, $currentVersion);
        $this->postJson($reviewApi, ['decision' => 'approve', 'review_version' => $currentVersion])->assertForbidden();

        $this->actingAs($admin, 'sanctum');
        $this->postJson($reviewApi, ['decision' => 'approve', 'review_version' => $initialVersion])->assertConflict();
        $this->getJson("/api/v1/admin/financial/payout-accounts?account={$id}")
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id);
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $adminNotice = $admin->unreadNotifications()->where('type', AdminActionNotification::class)->sole();
        $this->assertSame("/admin/payout-accounts?account={$id}", $adminNotice->data['mainAction']['action']);
        $this->assertStringNotContainsString('09112233', json_encode($adminNotice->data));

        $this->postJson($reviewApi, ['decision' => 'approve', 'review_version' => $currentVersion])
            ->assertOk()->assertJsonPath('data.status', DigitalProductPayoutMethod::STATUS_ACTIVE);
        $this->assertNotNull($adminNotice->fresh()->read_at);
        $approvedVersion = $account->fresh()->review_version;
        $this->postJson($reviewApi, ['decision' => 'approve', 'review_version' => $approvedVersion])
            ->assertOk()->assertJsonPath('data.review_version', $approvedVersion);
        $this->postJson($reviewApi, ['decision' => 'reject', 'review_version' => $currentVersion])->assertConflict();
        $rejected = $this->postJson($reviewApi, [
            'decision' => 'reject',
            'review_version' => $account->fresh()->review_version,
            'note' => 'Internal reviewer note',
            'creator_rejection_reason' => 'Update the account holder name.',
        ])->assertOk()->assertJsonPath('data.status', DigitalProductPayoutMethod::STATUS_REJECTED);
        $rejected->assertJsonMissingPath('data.creator_rejection_reason');

        $this->actingAs($owner, 'sanctum');
        $this->getJson($creatorApi)->assertOk()
            ->assertJsonPath('data.creator_rejection_reason', 'Update the account holder name.')
            ->assertJsonMissingPath('data.review_note');
        $this->deleteJson($creatorApi)->assertNoContent();
        $this->deleteJson($creatorApi)->assertNoContent();

        $transitions = PayoutAccountTransition::query()->where('payout_method_id', $id)->orderBy('id')->pluck('change')->all();
        $this->assertSame(['added', 'updated', 'approved', 'rejected', 'deactivated'], $transitions);

        $events = NotificationOutboxMessage::query()->where('event_type', NotificationEventType::PayoutAccountChanged->value)
            ->where('recipient_id', $owner->id)->pluck('id');
        $this->assertCount(5, $events);
        config()->set('broadcasting.default', 'reverb');
        $broadcaster = \Mockery::mock(Broadcaster::class);
        Broadcast::shouldReceive('connection')->andReturn($broadcaster);
        $broadcaster->shouldReceive('broadcast')->times(3)
            ->withArgs(fn (array $channels, string $event, array $payload) =>
                $channels[0]->name === "private-App.User.{$owner->id}" && $events->contains($payload['id']));
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $this->artisan('notifications:drain-outbox')->assertSuccessful();

        $notices = $owner->notifications()->whereIn('id', $events)->get();
        $this->assertCount(5, $notices);
        $this->assertFalse($admin->notifications()->whereIn('id', $events)->exists());
        foreach ($notices as $notice) {
            $this->assertSame('/account-settings/receiving-accounts', $notice->data['mainAction']['action']);
            $this->assertStringNotContainsString('09112233', json_encode($notice->data));
            $this->assertStringNotContainsString('Internal reviewer note', json_encode($notice->data));
            $this->assertStringNotContainsString('Update the account holder name.', json_encode($notice->data));
        }
    }

    private function stateful(): static
    {
        $csrfToken = 'admin-payout-accounts-filter';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }

    private function createAdmin(): User
    {
        $admin = $this->createUser();
        $admin->permissions()->attach(
            Permission::query()->firstOrCreate(['name' => 'admin.access']),
        );

        return $admin;
    }

    private function createUser(?string $name = null, ?string $email = null): User
    {
        $token = Str::lower(Str::random(10));

        return User::query()->forceCreate([
            'name' => $name ?? ('User '.$token),
            'username' => $token,
            'email' => $email ?? ($token.'@example.test'),
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
    }

    private function createPayoutMethod(
        User $creator,
        int $workspaceId,
        string $status,
        string $displayLabel,
    ): DigitalProductPayoutMethod {
        $code = 'bank_transfer_'.$creator->id.'_'.Str::random(4);
        $withdrawalMethod = DigitalProductWithdrawalMethod::query()->create([
            'name' => 'Bank transfer '.$code,
            'code' => $code,
            'destination_label' => 'Bank account number',
            'instructions' => null,
            'minimum_amount_cents' => 100,
            'maximum_amount_cents' => null,
            'is_active' => true,
            'position' => 1,
        ]);

        return DigitalProductPayoutMethod::query()->create([
            'workspace_id' => $workspaceId,
            'creator_id' => $creator->id,
            'withdrawal_method_id' => $withdrawalMethod->id,
            'type' => $withdrawalMethod->code,
            'bank_code' => 'cbe',
            'is_active' => true,
            'status' => $status,
            'approved_at' => $status === DigitalProductPayoutMethod::STATUS_ACTIVE ? now() : null,
            'approved_by' => $status === DigitalProductPayoutMethod::STATUS_ACTIVE ? $creator->id : null,
            'account_holder' => $creator->name,
            'destination' => '1234567890',
            'display_label' => $displayLabel,
        ]);
    }
}
