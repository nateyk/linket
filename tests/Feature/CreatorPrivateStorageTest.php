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
use Common\Files\Tus\TusCache;
use Common\Files\Uploads\Uploads;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use LogicException;
use Mockery;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Tests\TestCase;

class CreatorPrivateStorageTest extends TestCase
{
    use DatabaseTransactions;

    private ?string $testStorageRoot = null;
    private ?string $testTusUploadKey = null;

    protected function tearDown(): void
    {
        if ($this->testStorageRoot !== null && File::isDirectory($this->testStorageRoot)) {
            File::deleteDirectory($this->testStorageRoot);
        }
        if ($this->testTusUploadKey !== null) {
            File::delete(storage_path("tus/{$this->testTusUploadKey}"));
            (new TusCache())->delete($this->testTusUploadKey);
        }

        settings()->loadSettings();
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function testPendingDeletionWorkerRejectsAnOuterTransaction(): void
    {
        $this->expectException(LogicException::class);
        $this->expectExceptionMessage('Pending file deletions cannot be drained inside an existing transaction.');

        app(\App\Entitlements\DrainPendingFileDeletions::class)->run();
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

    public function testCreatorUsageReportsCombinedPrivateStorageAndConfiguredLimits(): void
    {
        settings()->set('billing.enable', false);
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->createFile($creator, $workspace, 'digitalProductFiles', 60);
        $this->createFile($creator, $workspace, 'courseVideos', 30);
        $this->createFile($creator, $workspace, 'courseResources', 20);
        $this->createFile($creator, $workspace, 'linkImages', 5000, true);
        $this->actingAs($creator);
        ActiveWorkspace::clearCache();

        $this->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.storage.used', 110)
            ->assertJsonPath('data.storage.total', 100);

        config(['store.default_benefits.max_private_storage_bytes' => 0]);
        $this->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.storage.used', 110)
            ->assertJsonPath('data.storage.total', 0);

        config([
            'store.default_benefits.max_private_storage_bytes' => null,
            'store.default_benefits.max_upload_bytes' => 100,
        ]);
        $this->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.storage.used', 110)
            ->assertJsonPath('data.storage.total', null);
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

    public function testExpiredReservationCountsUntilCleanupBeforeAttachingPrivateFiles(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->actingAs($creator);
        ActiveWorkspace::clearCache();
        $privateFile = $this->createFile($creator, $workspace, 'legacyPrivateFiles', 60);
        app(CreatorPrivateStorage::class)->reserve(
            $creator->id,
            $workspace->id,
            'digitalProductFiles',
            50,
            (string) Str::uuid(),
            null,
            'tus',
            expiresAt: now()->subMinute(),
        );

        try {
            app(DigitalProductMutationService::class)->create([
                'title' => 'Over quota with abandoned upload',
                'price_cents' => 100,
                'file_ids' => [$privateFile->id],
            ], $creator, null);
            $this->fail('An expired reservation still occupies storage until cleanup succeeds.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }

        $this->assertDatabaseMissing('digital_products', ['title' => 'Over quota with abandoned upload']);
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
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $tusUploadKey = (string) Str::uuid();
        $this->testTusUploadKey = $tusUploadKey;
        $disk = Uploads::disk('digitalProductFiles', $backendId);
        $disk->put("$storageKey/$storageKey", 'unfinished backend object');
        $tusPath = storage_path("tus/$tusUploadKey");
        File::ensureDirectoryExists(dirname($tusPath));
        file_put_contents($tusPath, 'unfinished tus upload');
        $cache = new TusCache();
        $cache->set($tusUploadKey, ['upload' => true], now()->addDay());

        $reservationId = app(CreatorPrivateStorage::class)->reserve(
            $creator->id,
            $workspace->id,
            'digitalProductFiles',
            100,
            $storageKey,
            $backendId,
            'tus',
            expiresAt: now()->addHour(),
            tusUploadKey: $tusUploadKey,
        );

        $this->travel(2)->hours();
        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertFalse($disk->exists("$storageKey/$storageKey"));
        $this->assertFalse(is_file($tusPath));
        $this->assertNull($cache->get($tusUploadKey));
        $this->assertSame(0, app(CreatorPrivateStorage::class)->cleanExpiredReservations());

        $this->assertReservationAllowed($creator, $workspace, 'courseResources', 100);
    }

    public function testFailedLocalCleanupRetainsReservationForRetry(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $reservationId = $this->reserveExpiredUpload($creator, $workspace, $backendId, $storageKey, 'local');
        $disk = Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('deleteDirectory')->times(3)->with($storageKey)->andReturn(false, true, true);
        $disk->shouldReceive('exists')->twice()->with("$storageKey/$storageKey")->andReturn(false, false);
        $disk->shouldReceive('directoryExists')->twice()->with($storageKey)->andReturn(false, false);
        $disk->shouldReceive('allFiles')->twice()->with($storageKey)->andReturn(['still-present'], []);
        Storage::shouldReceive('build')->times(3)->andReturn($disk);

        try {
            app(CreatorPrivateStorage::class)->cleanExpiredReservations();
            $this->fail('A failed backend deletion must retain the reservation.');
        } catch (RuntimeException $exception) {
            $this->assertSame('Abandoned upload data could not be removed from storage.', $exception->getMessage());
        }

        $this->assertDatabaseHas('creator_private_storage_reservations', ['id' => $reservationId]);

        try {
            app(CreatorPrivateStorage::class)->cleanExpiredReservations();
            $this->fail('Unverifiable backend deletion must retain the reservation.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(500, $exception->getStatusCode());
        }

        $this->assertDatabaseHas('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertSame(0, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
    }

    public function testPendingDeletionRetainsBytesUntilVerifiedAndSurvivesRollback(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $disk = Uploads::disk('digitalProductFiles', $backendId);
        $disk->put("$storageKey/$storageKey", str_repeat('x', 100));
        $file = $this->createFile($creator, $workspace, 'digitalProductFiles', 100, false, $storageKey, $backendId);
        $deletion = app(\Common\Files\Actions\Deletion\PermanentlyDeleteEntries::class);

        DB::beginTransaction();
        $deletion->execute([$file->id]);
        $this->assertDatabaseMissing('file_entries', ['id' => $file->id]);
        $this->assertTrue($disk->exists("$storageKey/$storageKey"));
        DB::rollBack();

        $this->assertDatabaseHas('file_entries', ['id' => $file->id]);
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertTrue($disk->exists("$storageKey/$storageKey"));

        $deletion->execute([$file->id]);
        $this->assertDatabaseMissing('file_entries', ['id' => $file->id]);
        $this->assertDatabaseHas('pending_file_deletions', [
            'creator_id' => $creator->id,
            'private_bytes' => 100,
        ]);
        $this->assertStorageRejected($creator, $workspace, 'courseResources', 1);

        $this->assertSame(1, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertFalse($disk->exists("$storageKey/$storageKey"));
        $this->assertReservationAllowed($creator, $workspace, 'courseResources', 1);
        $this->assertSame(0, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
    }

    public function testPendingDeletionDoesNotRemoveAReusedLiveStoragePath(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(200);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $disk = Uploads::disk('digitalProductFiles', $backendId);
        $disk->put("$storageKey/$storageKey", 'buyer file');
        $first = $this->createFile($creator, $workspace, 'digitalProductFiles', 50, false, $storageKey, $backendId);
        $this->createFile($creator, $workspace, 'digitalProductFiles', 50, false, $storageKey, $backendId);

        app(\Common\Files\Actions\Deletion\PermanentlyDeleteEntries::class)->execute([$first->id]);

        $this->assertSame(0, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
        $this->assertDatabaseHas('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertTrue($disk->exists("$storageKey/$storageKey"));
    }

    public function testTusCacheMergeDoesNotRecreateAnExpiredUpload(): void
    {
        $cache = new \Common\Files\Tus\TusCache();
        $uploadKey = (string) Str::uuid();
        $cache->set($uploadKey, [
            'offset' => 0,
            'expires_at' => now()->subMinute()->toRfc7231String(),
        ], now()->subMinute());

        $this->assertFalse($cache->merge($uploadKey, ['offset' => 1]));
        $this->assertNull($cache->get($uploadKey));
    }

    public function testExpiredTusCleanupSkipsAnUploadWhileItsLockIsHeld(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $uploadKey = (string) Str::uuid();
        $storage = app(CreatorPrivateStorage::class);
        $reservationId = $storage->reserve(
            $creator->id,
            $workspace->id,
            'digitalProductFiles',
            100,
            $storageKey,
            $backendId,
            'tus',
            expiresAt: now()->subMinute(),
            tusUploadKey: $uploadKey,
        );
        $path = storage_path('tus/'.$uploadKey);
        \Illuminate\Support\Facades\File::ensureDirectoryExists(dirname($path));
        \Illuminate\Support\Facades\File::put($path, 'active upload');

        app(\Common\Files\Tus\TusUploadLock::class)->run($uploadKey, function () use ($storage, $reservationId, $path): void {
            $this->assertSame(0, $storage->cleanExpiredReservations());
            $this->assertDatabaseHas('creator_private_storage_reservations', ['id' => $reservationId]);
            $this->assertFileExists($path);
        });

        $this->assertSame(1, $storage->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertFileDoesNotExist($path);
    }

    public function testExpiredCleanupNeverDeletesACommittedFile(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $disk = Uploads::disk('digitalProductFiles', $backendId);
        $disk->put("$storageKey/$storageKey", 'buyer-retained file');
        $this->createFile($creator, $workspace, 'digitalProductFiles', 100, false, $storageKey, $backendId);
        $reservationId = $this->reserveExpiredUpload($creator, $workspace, $backendId, $storageKey, 'local');

        try {
            app(CreatorPrivateStorage::class)->cleanExpiredReservations();
            $this->fail('A committed file must block abandoned-upload cleanup.');
        } catch (LogicException $exception) {
            $this->assertSame('An expired storage reservation references a committed file.', $exception->getMessage());
        }

        $this->assertDatabaseHas('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertTrue($disk->exists("$storageKey/$storageKey"));
        $this->assertDatabaseHas('file_entries', ['file_name' => $storageKey, 'backend_id' => $backendId]);
    }

    public function testS3MultipartCleanupVerifiesAbsenceAndRetriesFailures(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend('s3');
        $storageKey = (string) Str::uuid();
        $reservationId = $this->reserveExpiredUpload(
            $creator,
            $workspace,
            $backendId,
            $storageKey,
            's3-multipart',
            'multipart-id',
        );
        $disk = Mockery::mock(FilesystemAdapter::class);
        $client = Mockery::mock();
        $disk->shouldReceive('getClient')->twice()->andReturn($client);
        $disk->shouldReceive('path')->twice()->with("$storageKey/$storageKey")->andReturn("prefix/$storageKey/$storageKey");
        $disk->shouldReceive('deleteDirectory')->once()->with($storageKey)->andReturn(true);
        $disk->shouldReceive('exists')->once()->with("$storageKey/$storageKey")->andReturn(false);
        $disk->shouldReceive('directoryExists')->once()->with($storageKey)->andReturn(false);
        $disk->shouldReceive('allFiles')->once()->with($storageKey)->andReturn([]);
        $client->shouldReceive('abortMultipartUpload')->twice()->with([
            'Bucket' => 'private-storage-test',
            'Key' => "prefix/$storageKey/$storageKey",
            'UploadId' => 'multipart-id',
        ]);
        $client->shouldReceive('listParts')->twice()->with([
            'Bucket' => 'private-storage-test',
            'Key' => "prefix/$storageKey/$storageKey",
            'UploadId' => 'multipart-id',
        ])->andReturnUsing(
            fn () => [],
            fn () => throw new class extends RuntimeException {
                public function getAwsErrorCode(): string
                {
                    return 'NoSuchUpload';
                }
            },
        );
        Storage::shouldReceive('build')->twice()->andReturn($disk);

        try {
            app(CreatorPrivateStorage::class)->cleanExpiredReservations();
            $this->fail('An upload still present after abort must retain the reservation.');
        } catch (RuntimeException $exception) {
            $this->assertSame('The abandoned multipart upload is still present in storage.', $exception->getMessage());
        }

        $this->assertDatabaseHas('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertSame(0, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
    }

    public function testS3SimpleCleanupRemovesAndVerifiesTheUploadDirectory(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend('s3');
        $storageKey = (string) Str::uuid();
        $this->reserveExpiredUpload($creator, $workspace, $backendId, $storageKey, 's3-simple');
        $disk = Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('deleteDirectory')->once()->with($storageKey)->andReturn(true);
        $disk->shouldReceive('exists')->once()->with("$storageKey/$storageKey")->andReturn(false);
        $disk->shouldReceive('directoryExists')->once()->with($storageKey)->andReturn(false);
        $disk->shouldReceive('allFiles')->once()->with($storageKey)->andReturn([]);
        Storage::shouldReceive('build')->once()->andReturn($disk);

        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
        $this->assertSame(0, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
    }

    public function testPlanStorageMigrationUsesSystemKeysAndPreservesAdminValues(): void
    {
        $free = \Common\Billing\Models\Product::query()->where('system_key', 'free')->first();
        $free ??= \Common\Billing\Models\Product::query()->create([
            'uuid' => (string) Str::uuid(),
            'name' => 'Renamed entry plan',
            'free' => false,
            'system_key' => 'free',
            'storefront_benefits' => ['commission_bps' => 0],
        ]);
        $free->update([
            'name' => 'Renamed entry plan',
            'free' => false,
            'storefront_benefits' => ['commission_bps' => 0],
        ]);
        $pro = \Common\Billing\Models\Product::query()->where('system_key', 'pro')->first();
        $pro ??= \Common\Billing\Models\Product::query()->create([
            'uuid' => (string) Str::uuid(),
            'name' => 'Renamed paid plan',
            'free' => false,
            'system_key' => 'pro',
            'storefront_benefits' => ['commission_bps' => 0],
        ]);
        $pro->update([
            'name' => 'Renamed paid plan',
            'free' => false,
            'storefront_benefits' => ['commission_bps' => 0],
        ]);
        $decoyFree = \Common\Billing\Models\Product::query()->create([
            'uuid' => (string) Str::uuid(),
            'name' => 'Free',
            'free' => true,
            'storefront_benefits' => ['commission_bps' => 0],
        ]);
        $migration = require database_path('migrations/2026_12_11_073401_set_private_storage_plan_entitlements.php');

        $migration->up();

        $this->assertSame(1073741824, $free->fresh()->storefront_benefits['max_private_storage_bytes']);
        $this->assertSame(21474836480, $pro->fresh()->storefront_benefits['max_private_storage_bytes']);
        $this->assertArrayNotHasKey('max_private_storage_bytes', $decoyFree->fresh()->storefront_benefits);

        $free->update(['storefront_benefits' => ['max_private_storage_bytes' => null]]);
        $pro->update(['storefront_benefits' => ['max_private_storage_bytes' => 4321]]);
        $migration->up();
        $this->assertNull($free->fresh()->storefront_benefits['max_private_storage_bytes']);
        $this->assertSame(4321, $pro->fresh()->storefront_benefits['max_private_storage_bytes']);

        $free->update(['storefront_benefits' => ['max_private_storage_bytes' => 12345]]);
        $pro->update(['storefront_benefits' => ['max_private_storage_bytes' => 54321]]);
        $migration->down();

        $this->assertSame(12345, $free->fresh()->storefront_benefits['max_private_storage_bytes']);
        $this->assertSame(54321, $pro->fresh()->storefront_benefits['max_private_storage_bytes']);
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
        ?string $fileName = null,
        ?string $backendId = null,
    ): FileEntry {
        return FileEntry::query()->create([
            'name' => Str::random(12).'.pdf',
            'file_name' => $fileName ?? (string) Str::uuid(),
            'mime' => $public ? 'image/png' : 'application/pdf',
            'extension' => $public ? 'png' : 'pdf',
            'file_size' => $fileSize,
            'type' => 'file',
            'public' => $public,
            'upload_type' => $uploadType,
            'backend_id' => $backendId,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
    }

    private function configureStorageBackend(string $type = 'local'): string
    {
        $backendId = 'private-test';
        $this->testStorageRoot = $type === 'local'
            ? storage_path('framework/testing/private-storage-'.Str::uuid())
            : null;
        settings()->set('uploading.backends', [[
            'id' => $backendId,
            'name' => 'Private storage test',
            'type' => $type,
            'root' => $this->testStorageRoot,
            'config' => $type === 's3' ? ['bucket' => 'private-storage-test'] : [],
        ]]);
        settings()->set('uploading.types', [
            'digitalProductFiles' => ['backends' => [$backendId]],
            'courseVideos' => ['backends' => [$backendId]],
            'courseResources' => ['backends' => [$backendId]],
        ]);

        return $backendId;
    }

    private function reserveExpiredUpload(
        User $creator,
        Workspace $workspace,
        string $backendId,
        string $storageKey,
        string $strategy,
        ?string $multipartUploadId = null,
    ): string {
        return app(CreatorPrivateStorage::class)->reserve(
            $creator->id,
            $workspace->id,
            'digitalProductFiles',
            100,
            $storageKey,
            $backendId,
            $strategy,
            multipartUploadId: $multipartUploadId,
            expiresAt: now()->subMinute(),
        );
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
