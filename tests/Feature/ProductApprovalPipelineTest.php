<?php

namespace Tests\Feature;

use App\Biolinks\Models\Biolink;
use App\Courses\Services\CourseService;
use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutboxMessage;
use App\Storefront\Models\DigitalProduct;
use Common\Files\FileEntry;
use Common\Settings\Models\Setting;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProductApprovalPipelineTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        Setting::query()->where('name', 'like', 'product.%')->delete();
        settings()->loadSettings();
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function testProductReviewHelpersAndCasts(): void
    {
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'review_requested_at' => now(),
            'review_requested_by' => $creator->id,
        ]);

        $fresh = DigitalProduct::find($product->id);
        $this->assertInstanceOf(\Illuminate\Support\Carbon::class, $fresh->review_requested_at);
        $this->assertTrue($fresh->hasPendingUpdate());

        $fresh->update(['status' => 'draft']);
        $this->assertFalse($fresh->fresh()->hasPendingUpdate());
    }

    public function testReviewEventsRelationAndMetaCast(): void
    {
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator);

        $product->reviewEvents()->create([
            'actor_id' => $creator->id,
            'actor_role' => 'creator',
            'event' => 'created',
            'from_status' => null,
            'to_status' => 'draft',
            'meta' => ['changed' => ['title']],
        ]);

        $event = $product->reviewEvents()->first();
        $this->assertSame('created', $event->event);
        $this->assertSame(['changed' => ['title']], $event->meta);
        $this->assertSame($creator->id, $event->actor_id);
    }

    public function testRecordWritesActorRoleAndMeta(): void
    {
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator);

        $history = app(\App\Storefront\ProductReviewHistory::class);
        $history->record($product, 'created', null, 'draft', $creator, 'creator');
        $history->record($product, 'approved', 'pending_approval', 'approved', $creator, 'admin');
        $history->record($product, 'updated', 'approved', 'approved', null, 'system', null, ['changed' => ['title']]);

        $events = $product->reviewEvents()->orderBy('id')->get();
        $this->assertSame(['creator', 'admin', 'system'], $events->pluck('actor_role')->all());
        $this->assertSame(['changed' => ['title']], $events->last()->meta);
        $this->assertNull($events->last()->actor_id);
        $this->assertSame('approved', $events->last()->to_status);
    }

    public function testRecordForcesSystemRoleWhenNoActor(): void
    {
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator);

        app(\App\Storefront\ProductReviewHistory::class)
            ->record($product, 'updated', 'approved', 'approved', null, 'creator');

        $this->assertSame('system', $product->reviewEvents()->first()->actor_role);
    }

    public function testPreviouslyApprovedResubmissionUsesUpdatePolicy(): void
    {
        settings()->save([
            'product.adding_requires_review' => 0,
            'product.updating_requires_review' => 1,
        ]);
        [$creator, $workspace] = $this->creatorContext();
        $file = $this->createFile($creator, $workspace);
        $product = $this->product($workspace, $creator, [
            'status' => 'rejected',
            'approved_at' => now(),
        ]);
        $product->files()->attach($file->id);

        $this->stateful()->actingAs($creator)
            ->postJson("/api/v1/items/{$product->id}/submit")
            ->assertOk();

        $this->assertSame('pending_approval', $product->fresh()->status);
        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'update_submitted',
            'actor_role' => 'creator',
        ]);
        $this->stateful()->actingAs($creator)
            ->postJson("/api/v1/items/{$product->id}/submit")
            ->assertUnprocessable();
        $this->assertSame(
            NotificationEventType::ProductReviewRequested,
            NotificationOutboxMessage::query()->where('recipient_id', $creator->id)->sole()->event_type,
        );
    }

    public function testFirstSubmissionStillUsesAddingPolicy(): void
    {
        settings()->save([
            'product.adding_requires_review' => 0,
            'product.updating_requires_review' => 1,
        ]);
        [$creator, $workspace] = $this->creatorContext();
        $file = $this->createFile($creator, $workspace);
        $product = $this->product($workspace, $creator, ['status' => 'draft']);
        $product->files()->attach($file->id);

        $this->stateful()->actingAs($creator)
            ->postJson("/api/v1/items/{$product->id}/submit")
            ->assertOk();

        $this->assertSame('approved', $product->fresh()->status);
        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'submitted',
            'actor_role' => 'creator',
        ]);
        $message = NotificationOutboxMessage::query()->where('recipient_id', $creator->id)->sole();
        $this->assertSame(NotificationEventType::ProductAutoPublished, $message->event_type);
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $this->assertStringContainsString('published automatically', $creator->notifications()->findOrFail($message->id)->data['lines'][0]['content']);
    }

    public function testEditingApprovedProductQueuesReviewAndStaysLive(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$creator, $workspace, $product, $file, $biolink] = $this->approvedProductWithStore();

        $this->stateful()->actingAs($creator)->putJson(
            "/api/v1/items/{$product->id}",
            ['title' => 'Edited live', 'price_cents' => 1000, 'currency' => 'ETB', 'file_ids' => [$file->id]],
        )->assertOk();

        $fresh = $product->fresh();
        $this->assertSame('approved', $fresh->status);
        $this->assertNotNull($fresh->review_requested_at);
        $this->assertSame($creator->id, $fresh->review_requested_by);
        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'updated',
            'actor_role' => 'creator',
        ]);

        $event = $product->reviewEvents()->where('event', 'updated')->latest('id')->first();
        $this->assertTrue($event->meta['review_requested'] ?? false);

        $listed = $this->stateful()->getJson("/api/v1/public/stores/{$biolink->id}/digital-products");
        $listed->assertOk();
        $this->assertNotNull(collect($listed->json('data'))->firstWhere('id', $product->id));
    }

    public function testEditingApprovedProductWithoutUpdateReviewStaysClean(): void
    {
        settings()->save(['product.updating_requires_review' => 0]);
        [$creator, $workspace, $product, $file] = $this->approvedProductWithStore();

        $this->stateful()->actingAs($creator)->putJson(
            "/api/v1/items/{$product->id}",
            ['title' => 'Edited live', 'price_cents' => 1000, 'currency' => 'ETB', 'file_ids' => [$file->id]],
        )->assertOk();

        $fresh = $product->fresh();
        $this->assertSame('approved', $fresh->status);
        $this->assertNull($fresh->review_requested_at);
    }

    public function testSecondEditDoesNotResetReviewRequestedAt(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$creator, $workspace] = $this->creatorContext();
        $file = $this->createFile($creator, $workspace);
        $queuedAt = now()->subHour()->startOfSecond();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'review_requested_at' => $queuedAt,
            'review_requested_by' => $creator->id,
        ]);
        $product->files()->attach($file->id);

        $this->stateful()->actingAs($creator)->putJson(
            "/api/v1/items/{$product->id}",
            ['title' => 'Second edit', 'price_cents' => 1000, 'currency' => 'ETB', 'file_ids' => [$file->id]],
        )->assertOk();

        $this->assertTrue($queuedAt->equalTo($product->fresh()->review_requested_at));
    }

    public function testNoOpEditDoesNotQueueReviewOrRecordUpdatedEvent(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$creator, $workspace, $product, $file] = $this->approvedProductWithStore();

        $this->stateful()->actingAs($creator)->putJson(
            "/api/v1/items/{$product->id}",
            [
                'title' => $product->title,
                'price_cents' => $product->price_cents,
                'currency' => $product->currency,
                'file_ids' => [$file->id],
            ],
        )->assertOk();

        $fresh = $product->fresh();
        $this->assertSame('approved', $fresh->status);
        $this->assertNull($fresh->review_requested_at);
        $this->assertDatabaseMissing('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'updated',
        ]);
    }

    public function testCreatingProductRecordsCreatedEvent(): void
    {
        settings()->save(['product.adding_requires_review' => 1]);
        [$creator, $workspace] = $this->creatorContext();
        $file = $this->createFile($creator, $workspace);

        $response = $this->stateful()->actingAs($creator)->postJson('/api/v1/items', [
            'title' => 'New product',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'file_ids' => [$file->id],
        ]);
        $response->assertCreated();

        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $response->json('data.id'),
            'event' => 'created',
            'actor_role' => 'creator',
        ]);

        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $response->json('data.id'),
            'event' => 'created',
            'to_status' => 'draft',
        ]);
        $this->assertFalse(NotificationOutboxMessage::query()->where('recipient_id', $creator->id)->exists());
    }

    public function testCourseBuilderPublishAndProductSubmitShareOneReviewRequest(): void
    {
        settings()->save(['product.adding_requires_review' => 1]);
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, ['type' => 'course', 'status' => 'draft']);
        $course = app(CourseService::class)->ensureForProduct($product);
        $chapter = $course->chapters()->create(['title' => 'Chapter', 'sort_order' => 0]);
        $course->lessons()->create([
            'course_id' => $course->id,
            'chapter_id' => $chapter->id,
            'title' => 'Published lesson',
            'status' => 'published',
            'content_type' => 'readable',
            'sort_order' => 0,
        ]);

        $this->stateful()->actingAs($creator)->postJson("/api/v1/courses/{$course->id}/publish")->assertOk();
        $this->stateful()->actingAs($creator)->postJson("/api/v1/items/{$product->id}/submit")->assertUnprocessable();
        $this->stateful()->actingAs($creator)->postJson("/api/v1/courses/{$course->id}/publish")->assertOk();

        $this->assertSame('pending_approval', $product->fresh()->status);
        $message = NotificationOutboxMessage::query()->where('recipient_id', $creator->id)->sole();
        $this->assertSame(NotificationEventType::ProductReviewRequested, $message->event_type);
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $notice = $creator->notifications()->findOrFail($message->id);
        $this->assertStringEndsWith("/dashboard/items/{$product->id}/course", $notice->data['mainAction']['action']);
    }

    public function testCourseMetadataAcknowledgesOnlyTheFirstReviewRequest(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'type' => 'course', 'status' => 'approved', 'approved_at' => now(),
        ]);
        $course = app(CourseService::class)->ensureForProduct($product);
        $url = "/api/v1/courses/{$course->id}";

        $this->stateful()->actingAs($creator)->putJson($url, ['title' => $product->title])->assertOk();
        $this->assertFalse(NotificationOutboxMessage::query()->where('recipient_id', $creator->id)->exists());
        $this->stateful()->actingAs($creator)->putJson($url, ['title' => 'First revision'])->assertOk();
        $this->stateful()->actingAs($creator)->putJson($url, ['title' => 'Second revision'])->assertOk();

        $notice = NotificationOutboxMessage::query()->where('recipient_id', $creator->id)->sole();
        $this->assertSame(NotificationEventType::ProductReviewRequested, $notice->event_type);
        $this->assertSame('First revision', $product->reviewEvents()->findOrFail($notice->aggregate_id)->notification_snapshot['title']);
        $this->assertSame('approved', $product->fresh()->status);
    }

    public function testStorefrontPlacementChangeDoesNotStartAReview(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$creator, $workspace, $product, $file] = $this->approvedProductWithStore();

        $this->stateful()->actingAs($creator)->putJson("/api/v1/items/{$product->id}", [
            'title' => $product->title,
            'price_cents' => $product->price_cents,
            'currency' => $product->currency,
            'file_ids' => [$file->id],
            'biolink_ids' => [],
        ])->assertOk();

        $this->assertNull($product->fresh()->review_requested_at);
        $this->assertFalse(NotificationOutboxMessage::query()->where('recipient_id', $creator->id)->exists());
    }

    public function testFileOnlyEditRecordsUpdatedEvent(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$creator, $workspace, $product, $file] = $this->approvedProductWithStore();
        $second = FileEntry::query()->create([
            'name' => 'second.pdf',
            'file_name' => 'second-' . Str::random(8) . '.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);

        $this->stateful()->actingAs($creator)->putJson(
            "/api/v1/items/{$product->id}",
            [
                'title' => $product->title,
                'price_cents' => $product->price_cents,
                'currency' => $product->currency,
                'file_ids' => [$file->id, $second->id],
            ],
        )->assertOk();

        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'updated',
            'actor_role' => 'creator',
        ]);

        $event = $product->reviewEvents()->where('event', 'updated')->latest('id')->first();
        $this->assertContains('file_ids', $event->meta['changed']);
    }

    public function testCourseContentChangeQueuesReviewAndStaysPublished(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'type' => 'course',
        ]);
        $course = \App\Courses\Models\Course::query()->create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $creator->id,
            'published_at' => now(),
        ]);

        app(\App\Courses\Services\CourseService::class)->revertApprovalForContentChange($course);
        app(\App\Courses\Services\CourseService::class)->revertApprovalForContentChange($course);

        $this->assertSame('approved', $product->fresh()->status);
        $this->assertNotNull($product->fresh()->review_requested_at);
        $this->assertNotNull($course->fresh()->published_at);
        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'updated',
        ]);
        $this->assertSame(
            NotificationEventType::ProductReviewRequested,
            NotificationOutboxMessage::query()->where('recipient_id', $creator->id)->sole()->event_type,
        );
    }

    public function testCourseContentChangeWithoutUpdateReviewStaysClean(): void
    {
        settings()->save(['product.updating_requires_review' => 0]);
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'type' => 'course',
        ]);
        $course = \App\Courses\Models\Course::query()->create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $creator->id,
            'published_at' => now(),
        ]);

        app(\App\Courses\Services\CourseService::class)->revertApprovalForContentChange($course);

        $this->assertSame('approved', $product->fresh()->status);
        $this->assertNull($product->fresh()->review_requested_at);
        $this->assertNotNull($course->fresh()->published_at);
    }

    public function testCourseContentChangeQueuesReviewWhenPlatformRequiresCourseApproval(): void
    {
        settings()->save(['product.updating_requires_review' => 0]);
        config()->set('store.courses_require_approval', true);
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'type' => 'course',
        ]);
        $course = \App\Courses\Models\Course::query()->create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $creator->id,
            'published_at' => now(),
        ]);

        app(\App\Courses\Services\CourseService::class)->revertApprovalForContentChange($course);

        $this->assertSame('approved', $product->fresh()->status);
        $this->assertNotNull($product->fresh()->review_requested_at);
        $this->assertNotNull($course->fresh()->published_at);
        $this->assertDatabaseHas('digital_product_review_events', [
            'digital_product_id' => $product->id,
            'event' => 'updated',
        ]);
    }

    public function testCourseContentChangeLeavesNoFlagWhenBothReviewPoliciesOff(): void
    {
        settings()->save(['product.updating_requires_review' => 0]);
        config()->set('store.courses_require_approval', false);
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'type' => 'course',
        ]);
        $course = \App\Courses\Models\Course::query()->create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $creator->id,
            'published_at' => now(),
        ]);

        app(\App\Courses\Services\CourseService::class)->revertApprovalForContentChange($course);

        $this->assertSame('approved', $product->fresh()->status);
        $this->assertNull($product->fresh()->review_requested_at);
        $this->assertNotNull($course->fresh()->published_at);
    }

    public function testCreatorIndexExposesPendingUpdateFlag(): void
    {
        settings()->save(['product.updating_requires_review' => 1]);
        [$creator, $workspace] = $this->creatorContext();
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
            'review_requested_at' => now(),
        ]);

        $response = $this->stateful()->actingAs($creator)->getJson('/api/v1/items');

        $response->assertOk();
        $row = collect($response->json('data'))->firstWhere('id', $product->id);
        $this->assertNotNull($row);
        $this->assertTrue($row['has_pending_update']);
        $this->assertNotNull($row['review_requested_at']);
    }

    private function creatorContext(): array
    {
        $creator = $this->createCreator();
        $workspace = $creator->workspaces()->first();
        ActiveWorkspace::clearCache();

        return [$creator, $workspace];
    }

    private function createCreator(): User
    {
        $user = User::query()->forceCreate([
            'name' => 'Creator ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);

        if (!Workspace::query()->where('owner_id', $user->id)->where('is_personal', true)->exists()) {
            (new CreateWorkspace())->createPersonalWorkspace($user);
        }

        return $user;
    }

    private function createFile(User $creator, Workspace $workspace): FileEntry
    {
        return FileEntry::query()->create([
            'name' => 'test.pdf',
            'file_name' => 'test.pdf',
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 100,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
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

    private function approvedProductWithStore(): array
    {
        [$creator, $workspace] = $this->creatorContext();
        $file = $this->createFile($creator, $workspace);
        $biolink = Biolink::query()->create([
            'back_half' => Str::random(8),
            'name' => 'Test Storefront',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);
        $product = $this->product($workspace, $creator, [
            'status' => 'approved',
            'approved_at' => now(),
        ]);
        $product->files()->attach($file->id);
        $product->biolinks()->attach($biolink->id);

        return [$creator, $workspace, $product, $file, $biolink];
    }

    private function stateful(): static
    {
        $csrfToken = 'test-csrf-token';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }
}
