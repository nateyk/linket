<?php

namespace Tests\Feature;

use App\Entitlements\CreatorPrivateStorage;
use App\Courses\Models\Chapter;
use App\Courses\Models\Course;
use App\Courses\Models\Lesson;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\DigitalProductMutationService;
use Common\Files\FileEntry;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Tests\TestCase;

class CreatorPrivateStorageTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        parent::tearDown();
        settings()->loadSettings();
        ActiveWorkspace::clearCache();
    }

    public function testFreeCreatorSharesOneGigabyteAcrossDigitalAndCourseFiles(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(1073741824);
        $this->createFile($creator, $workspace, 'linkImages', 3221225472, true);

        $digitalFile = $this->commitFile($creator, $workspace, 'digitalProductFiles', 536870912);
        $courseResource = $this->commitFile($creator, $workspace, 'courseResources', 536870912);

        $this->assertSame(1073741824, (int) DB::table('file_entries')
            ->whereIn('id', [$digitalFile->id, $courseResource->id])
            ->sum('file_size'));

        $this->assertStorageRejected($creator, $workspace, 'courseVideos', 1);
        $this->assertDatabaseCount('creator_private_storage_reservations', 0);
    }

    public function testProCreatorCanUseTwentyGigabytesAcrossDigitalAndCourseFiles(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(21474836480);

        $digitalFile = $this->commitFile($creator, $workspace, 'digitalProductFiles', 11811160064);
        $courseVideo = $this->commitFile($creator, $workspace, 'courseVideos', 9663676416);

        $this->assertSame(21474836480, (int) DB::table('file_entries')
            ->whereIn('id', [$digitalFile->id, $courseVideo->id])
            ->sum('file_size'));

        $this->assertStorageRejected($creator, $workspace, 'courseResources', 1);
    }

    public function testReplacingProductFilesRetainsSoldBytesAndPhysicalDeletionFreesSpace(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $original = $this->commitFile($creator, $workspace, 'digitalProductFiles', 70);
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Storage test product',
            'price_cents' => 100,
            'currency' => 'ETB',
            'type' => 'digital',
        ]);
        $product->files()->attach($original->id);
        $orderId = DB::table('storefront_orders')->insertGetId([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $creator->id,
            'currency' => 'ETB',
            'gross_amount_cents' => 100,
            'commission_bps' => 0,
            'platform_fee_cents' => 0,
            'creator_earnings_cents' => 100,
            'status' => 'paid',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('download_entitlements')->insert([
            'token' => (string) Str::uuid(),
            'storefront_order_id' => $orderId,
            'file_entry_id' => $original->id,
            'expires_at' => now()->addDay(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $replacement = $this->commitFile($creator, $workspace, 'digitalProductFiles', 30);
        $product->files()->sync([$replacement->id]);

        $this->assertDatabaseHas('download_entitlements', ['file_entry_id' => $original->id]);
        $this->assertModelExists($original);
        $this->assertStorageRejected($creator, $workspace, 'courseResources', 1);

        $replacement->delete();
        $this->assertStorageRejected($creator, $workspace, 'courseResources', 1);
        config(['store.default_benefits.max_private_storage_bytes' => 50]);
        $replacement->forceDelete();

        $this->assertStorageRejected($creator, $workspace, 'courseVideos', 1);
    }

    public function testAttachingExistingPrivateFilesToProductChecksAggregateQuota(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->actingAs($creator);
        ActiveWorkspace::clearCache();
        $this->commitFile($creator, $workspace, 'digitalProductFiles', 60);
        $privateFile = $this->createFile($creator, $workspace, 'legacyPrivateFiles', 50);

        try {
            app(DigitalProductMutationService::class)->create([
                'title' => 'Over quota guide',
                'price_cents' => 100,
                'file_ids' => [$privateFile->id],
            ], $creator, null);
            $this->fail('Attaching the private file should exceed the creator quota.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }

        $this->assertDatabaseMissing('digital_products', ['title' => 'Over quota guide']);
        $this->assertDatabaseMissing('digital_product_files', ['file_entry_id' => $privateFile->id]);
    }

    public function testReplacingAttachedFilesAllowsNonGrowingStorageUsage(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->actingAs($creator);
        ActiveWorkspace::clearCache();
        $existingFile = $this->createFile($creator, $workspace, 'legacyPrivateFiles', 70);
        $product = app(DigitalProductMutationService::class)->create([
            'title' => 'Storage replacement guide',
            'price_cents' => 100,
            'file_ids' => [$existingFile->id],
        ], $creator, null);
        $replacement = $this->createFile($creator, $workspace, 'legacyPrivateFiles', 30);

        $updated = app(DigitalProductMutationService::class)->update(
            $product,
            ['file_ids' => [$replacement->id]],
            null,
        );

        $this->assertSame([$replacement->id], $updated->files()->pluck('file_entries.id')->all());
        $this->assertSame(30, (int) DB::table('file_entries')
            ->whereIn('id', DB::table('digital_product_files')->select('file_entry_id'))
            ->where('workspace_id', $workspace->id)
            ->sum('file_size'));
    }

    public function testAttachingTheSamePrivateFileAcrossProductsAndResourcesCountsItOnce(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(50);
        $this->actingAs($creator);
        ActiveWorkspace::clearCache();
        $privateFile = $this->createFile($creator, $workspace, 'legacyPrivateFiles', 50);
        app(DigitalProductMutationService::class)->create([
            'title' => 'Shared file guide',
            'price_cents' => 100,
            'file_ids' => [$privateFile->id],
        ], $creator, null);
        $lesson = $this->createCourseLesson($creator, $workspace);
        ActiveWorkspace::clearCache();

        $this->stateful()->actingAs($creator)
            ->postJson("/api/v1/course-lessons/{$lesson->id}/resources?workspace_id={$workspace->id}", [
                'file_entry_id' => $privateFile->id,
            ])
            ->assertCreated();

        $this->assertDatabaseHas('digital_product_files', ['file_entry_id' => $privateFile->id]);
        $this->assertDatabaseHas('course_lesson_resources', ['file_entry_id' => $privateFile->id]);
    }

    public function testAttachingExistingPrivateFilesToCourseResourcesChecksAggregateQuota(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->commitFile($creator, $workspace, 'courseResources', 60);
        $privateFile = $this->createFile($creator, $workspace, 'legacyPrivateFiles', 50);
        $lesson = $this->createCourseLesson($creator, $workspace);
        ActiveWorkspace::clearCache();

        $this->stateful()->actingAs($creator)
            ->postJson("/api/v1/course-lessons/{$lesson->id}/resources?workspace_id={$workspace->id}", [
                'file_entry_id' => $privateFile->id,
            ])
            ->assertStatus(422);

        $this->assertDatabaseMissing('course_lesson_resources', ['file_entry_id' => $privateFile->id]);
    }

    public function testAttachingExistingPrivateVideoChecksAggregateQuota(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->commitFile($creator, $workspace, 'courseVideos', 60);
        $video = $this->createFile($creator, $workspace, 'legacyPrivateFiles', 50);
        $video->update(['name' => 'lesson.mp4', 'extension' => 'mp4', 'mime' => 'video/mp4']);
        $lesson = $this->createCourseLesson($creator, $workspace);
        ActiveWorkspace::clearCache();

        $this->stateful()->actingAs($creator)
            ->putJson("/api/v1/course-lessons/{$lesson->id}?workspace_id={$workspace->id}", [
                'video_type' => 'upload',
                'video_file_entry_id' => $video->id,
            ])
            ->assertStatus(422);

        $this->assertNull($lesson->fresh()->video_file_entry_id);
    }

    public function testExpiredAbandonedUploadReservationStopsConsumingStorage(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $reservationId = app(CreatorPrivateStorage::class)->reserve(
            $creator->id,
            $workspace->id,
            'digitalProductFiles',
            100,
            'abandoned-upload',
            null,
            'tus',
            expiresAt: now()->addHour(),
        );

        $this->travel(2)->hours();
        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);

        $this->assertReservationAllowed($creator, $workspace, 'courseResources', 100);
    }

    private function creatorWithLimit(int $limit): array
    {
        settings()->set('billing.enable', false);
        config([
            'store.default_benefits' => array_merge(config('store.default_benefits'), [
                'max_private_storage_bytes' => $limit,
            ]),
        ]);

        $creator = User::factory()->create(['email_verified_at' => now()]);
        $workspace = $creator->workspaces()->where('is_personal', true)->first()
            ?? (new CreateWorkspace())->createPersonalWorkspace($creator);

        return [$creator, $workspace];
    }

    private function commitFile(User $creator, Workspace $workspace, string $uploadType, int $fileSize): FileEntry
    {
        $storage = app(CreatorPrivateStorage::class);
        $reservationId = $storage->reserve(
            $creator->id,
            $workspace->id,
            $uploadType,
            $fileSize,
            (string) Str::uuid(),
            null,
            'tus',
        );

        return $storage->commit(
            $reservationId,
            $creator->id,
            $workspace->id,
            $uploadType,
            $fileSize,
            fn (): FileEntry => $this->createFile($creator, $workspace, $uploadType, $fileSize),
        );
    }

    private function createFile(
        User $creator,
        Workspace $workspace,
        string $uploadType,
        int $fileSize,
        bool $public = false,
    ): FileEntry {
        return FileEntry::query()->create([
            'name' => Str::random(12).'.pdf',
            'file_name' => (string) Str::uuid(),
            'mime' => $public ? 'image/png' : 'application/pdf',
            'extension' => $public ? 'png' : 'pdf',
            'file_size' => $fileSize,
            'type' => 'file',
            'public' => $public,
            'upload_type' => $uploadType,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
    }

    private function createCourseLesson(User $creator, Workspace $workspace): Lesson
    {
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Storage test course',
            'price_cents' => 100,
            'currency' => 'ETB',
            'type' => 'course',
        ]);
        $course = Course::query()->create([
            'digital_product_id' => $product->id,
            'instructor_user_id' => $creator->id,
        ]);
        $chapter = Chapter::query()->create([
            'course_id' => $course->id,
            'title' => 'Storage test chapter',
            'sort_order' => 0,
        ]);

        return Lesson::query()->create([
            'chapter_id' => $chapter->id,
            'course_id' => $course->id,
            'title' => 'Storage test lesson',
            'content_type' => 'video',
            'status' => 'draft',
            'sort_order' => 0,
        ]);
    }

    private function stateful(): static
    {
        $token = 'test-csrf-token';

        return $this->withSession(['_token' => $token])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $token);
    }

    private function assertStorageRejected(
        User $creator,
        Workspace $workspace,
        string $uploadType,
        int $fileSize,
    ): void {
        try {
            $this->assertReservationAllowed($creator, $workspace, $uploadType, $fileSize);
            $this->fail('The storage reservation should have exceeded the creator limit.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }
    }

    private function assertReservationAllowed(
        User $creator,
        Workspace $workspace,
        string $uploadType,
        int $fileSize,
    ): void {
        $reservationId = app(CreatorPrivateStorage::class)->reserve(
            $creator->id,
            $workspace->id,
            $uploadType,
            $fileSize,
            (string) Str::uuid(),
            null,
            'tus',
        );

        $this->assertIsString($reservationId);
    }
}
