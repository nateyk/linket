<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\AdminActionNotification;
use App\Storefront\ProductReviewHistory;
use App\Storefront\Models\DigitalProduct;
use Common\Permissions\Models\Permission;
use Common\Settings\Models\Setting;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminProductReviewQueueTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        Setting::query()->where('name', 'like', 'product.%')->delete();
        settings()->loadSettings();
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_review_alerts_for_products_and_courses_resolve_after_a_decision(): void
    {
        $admin = $this->createAdmin();
        [$creator, $workspace] = $this->creatorContext();
        $history = app(ProductReviewHistory::class);
        $product = $this->product($workspace, $creator, ['status' => 'pending_approval']);
        $course = $this->product($workspace, $creator, [
            'type' => 'course',
            'status' => 'approved',
            'approved_at' => now()->subDay(),
            'review_requested_at' => now(),
        ]);
        $autoPublished = $this->product($workspace, $creator, ['status' => 'approved']);

        $history->recordSubmission($product, 'draft', false, $creator);
        $history->recordUpdate($course, $creator, ['title'], true);
        $history->recordUpdate($course, $creator, ['title'], false);
        $history->recordSubmission($autoPublished, 'draft', false, $creator);

        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $notices = $admin->unreadNotifications()->where('type', AdminActionNotification::class)
            ->get()->keyBy('data.mainAction.action');
        $this->assertCount(2, $notices);
        $this->assertSame('Product ready for review.', $notices["/admin/items/{$product->id}"]->data['lines'][0]['content']);
        $this->assertSame('Course ready for review.', $notices["/admin/items/{$course->id}"]->data['lines'][0]['content']);
        $this->assertFalse($creator->notifications()->where('type', AdminActionNotification::class)->exists());

        $this->stateful()->actingAs($admin)->postJson("/api/v1/admin/items/{$product->id}/approve")->assertOk();
        $this->assertNotNull($notices["/admin/items/{$product->id}"]->fresh()->read_at);
        $this->assertNull($notices["/admin/items/{$course->id}"]->fresh()->read_at);
    }

    public function testUpdatedScopeReturnsOnlyUnreviewedUpdates(): void
    {
        $admin = $this->createAdmin();
        [$creator, $workspace] = $this->creatorContext();

        $flagged = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'review_requested_at' => now(),
            'review_requested_by' => $creator->id,
        ]);
        $clean = $this->product($workspace, $creator, ['status' => 'approved', 'approved_at' => now()]);
        $pending = $this->product($workspace, $creator, ['status' => 'pending_approval']);

        $response = $this->stateful()->actingAs($admin)->getJson('/api/v1/admin/items?scope=updated');

        $response->assertOk();
        $ids = collect($response->json('data'))->pluck('id')->all();
        $this->assertContains($flagged->id, $ids);
        $this->assertNotContains($clean->id, $ids);
        $this->assertNotContains($pending->id, $ids);
        $response->assertJsonPath('meta.counters.updated.total', 1);
    }

    public function testIndexExposesHasPendingUpdateForRows(): void
    {
        $admin = $this->createAdmin();
        [$creator, $workspace] = $this->creatorContext();

        $flagged = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'review_requested_at' => now(),
            'review_requested_by' => $creator->id,
        ]);
        $clean = $this->product($workspace, $creator, ['status' => 'approved', 'approved_at' => now()]);

        $response = $this->stateful()->actingAs($admin)->getJson('/api/v1/admin/items');

        $response->assertOk();
        $rows = collect($response->json('data'))->keyBy('id');
        $this->assertTrue($rows->get($flagged->id)['has_pending_update']);
        $this->assertFalse($rows->get($clean->id)['has_pending_update']);
    }

    public function testQueueIncludesDraftAndArchivedWithoutAllowingModerationOfInactiveItems(): void
    {
        $admin = $this->createAdmin();
        [$creator, $workspace] = $this->creatorContext();
        $draft = $this->product($workspace, $creator, ['status' => 'draft', 'type' => 'ebook']);
        $archived = $this->product($workspace, $creator, ['status' => 'archived', 'type' => 'audio']);
        $pending = $this->product($workspace, $creator, ['status' => 'pending_approval']);
        $approved = $this->product($workspace, $creator, ['status' => 'approved', 'type' => 'course']);
        $updated = $this->product($workspace, $creator, [
            'status' => 'approved',
            'review_requested_at' => now(),
            'pending_review_snapshot' => ['title' => 'Previous title'],
        ]);
        $this->stateful()->actingAs($admin);

        foreach ([
            ['status=draft', 'draft', [$draft->id]],
            ['status=archived', 'archived', [$archived->id]],
            ['status=pending_approval', 'pending_approval', [$pending->id]],
            ['scope=updated', 'updated', [$updated->id]],
            ['status=published', 'published', [$approved->id]],
            ['status=approved', 'approved', [$approved->id, $updated->id]],
        ] as [$filter, $counter, $expected]) {
            $response = $this->getJson('/api/v1/admin/items?'.$filter)->assertOk();
            $this->assertEqualsCanonicalizing($expected, collect($response->json('data'))->pluck('id')->all());
            $response->assertJsonPath('meta.counters.'.$counter.'.total', count($expected));
        }

        $this->getJson('/api/v1/admin/items?scope=updated')->assertJsonPath('data.0.update_reverts_on_rejection', true);
        $page = $this->getJson('/api/v1/admin/items?status=approved&perPage=1&page=2')->assertOk();
        $page->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.counters.approved.total', 2);

        foreach ([$draft, $archived] as $inactive) {
            $this->postJson("/api/v1/admin/items/{$inactive->id}/approve")->assertStatus(422);
            $this->postJson("/api/v1/admin/items/{$inactive->id}/reject", ['reason' => 'Not actionable'])->assertStatus(422);
            $this->assertSame($inactive->status, $inactive->fresh()->status);
        }
    }

    public function testAdminCanApproveAPendingUpdate(): void
    {
        $admin = $this->createAdmin();
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now()->subDay(),
            'review_requested_at' => now(),
            'review_requested_by' => $creator->id,
        ]);

        $this->stateful()->actingAs($admin)
            ->postJson("/api/v1/admin/items/{$product->id}/approve")
            ->assertOk();

        $fresh = $product->fresh();
        $this->assertSame('approved', $fresh->status);
        $this->assertNull($fresh->review_requested_at);
        $this->assertNull($fresh->review_requested_by);
        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'update_approved',
            'actor_role' => 'admin',
        ]);
    }

    public function testAdminCanRejectAPendingUpdateTakesItOffline(): void
    {
        $admin = $this->createAdmin();
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now()->subDay(),
            'review_requested_at' => now(),
            'review_requested_by' => $creator->id,
        ]);

        $this->stateful()->actingAs($admin)
            ->postJson("/api/v1/admin/items/{$product->id}/reject", ['reason' => 'Not suitable'])
            ->assertOk();

        $fresh = $product->fresh();
        $this->assertSame('rejected', $fresh->status);
        $this->assertNull($fresh->review_requested_at);
        $this->assertSame('Not suitable', $fresh->rejection_reason);
        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'update_rejected',
            'actor_role' => 'admin',
            'reason' => 'Not suitable',
        ]);
    }

    private function product(Workspace $workspace, User $creator, array $attributes = []): DigitalProduct
    {
        return DigitalProduct::query()->create(array_merge([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Product ' . Str::random(6),
            'price_cents' => 1000,
            'currency' => 'ETB',
            'type' => 'digital',
        ], $attributes));
    }

    private function creatorContext(): array
    {
        $creator = User::query()->forceCreate([
            'name' => 'Creator ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        if (!Workspace::query()->where('owner_id', $creator->id)->where('is_personal', true)->exists()) {
            (new CreateWorkspace())->createPersonalWorkspace($creator);
        }
        ActiveWorkspace::clearCache();

        return [$creator, $creator->workspaces()->first()];
    }

    private function createAdmin(): User
    {
        $user = User::query()->forceCreate([
            'name' => 'Admin ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $user->permissions()->attach(
            Permission::query()->firstOrCreate(['name' => 'admin']),
        );

        return $user;
    }

    private function stateful(): static
    {
        $csrfToken = 'test-csrf-token';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }
}
