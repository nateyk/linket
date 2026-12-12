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
use Tests\Feature\Support\CreatorPrivateStorageTestCase;

class PrivateStorageCleanupTest extends CreatorPrivateStorageTestCase
{
    protected function shouldRunOutsideDatabaseTransaction(): bool
    {
        return in_array($this->getName(), [
            'testExpiredAbandonedUploadReservationStaysChargedUntilVerifiedCleanup',
            'testFailedLocalCleanupRetainsPendingBytesForRetry',
        ], true);
    }

    public function testAttachingExistingPrivateFilesToCourseResourcesChecksAggregateQuota(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->commitFile($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 60]);
        $privateFile = $this->createFile($creator, $workspace, ['upload_type' => 'legacyPrivateFiles', 'file_size' => 50]);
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
        $this->commitFile($creator, $workspace, ['upload_type' => 'courseVideos', 'file_size' => 60]);
        $video = $this->createFile($creator, $workspace, ['upload_type' => 'legacyPrivateFiles', 'file_size' => 50]);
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

    public function testExpiredAbandonedUploadReservationStaysChargedUntilVerifiedCleanup(): void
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
            new \App\Entitlements\PrivateStorageReservationData(
                new \App\Entitlements\PrivateStorageReservationOwner($creator->id, $workspace->id),
                new \App\Entitlements\PrivateStorageFileData('digitalProductFiles', 100, $storageKey),
                new \App\Entitlements\PrivateStorageUploadData(
                    $backendId,
                    'tus',
                    expiresAt: now()->addHour(),
                    tusUploadKey: $tusUploadKey,
                ),
            ),
        );

        $this->travel(2)->hours();
        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertDatabaseHas('pending_file_deletions', ['creator_id' => $creator->id, 'private_bytes' => 100]);
        $this->assertTrue($disk->exists("$storageKey/$storageKey"));
        $this->assertTrue(is_file($tusPath));
        $this->assertNotNull($cache->get($tusUploadKey));
        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 1]);

        $this->assertSame(1, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertFalse($disk->exists("$storageKey/$storageKey"));
        $this->assertFalse(is_file($tusPath));
        $this->assertNull($cache->get($tusUploadKey));
        $this->assertSame(0, app(CreatorPrivateStorage::class)->cleanExpiredReservations());

        $this->assertReservationAllowed($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 100]);
    }

    public function testFailedLocalCleanupRetainsPendingBytesForRetry(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $this->reserveExpiredUpload($creator, $workspace, ['backend_id' => $backendId, 'storage_key' => $storageKey, 'strategy' => 'local']);
        $storage = app(CreatorPrivateStorage::class);
        $this->assertSame(1, $storage->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['creator_id' => $creator->id]);
        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 1]);

        $disk = Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('deleteDirectory')->times(3)->with($storageKey)->andReturn(false, true, true);
        $disk->shouldReceive('exists')->twice()->with("$storageKey/$storageKey")->andReturn(true, false);
        $disk->shouldReceive('directoryExists')->once()->with($storageKey)->andReturn(false);
        $disk->shouldReceive('allFiles')->once()->with($storageKey)->andReturn([]);
        Storage::shouldReceive('build')->times(3)->andReturn($disk);

        $drainer = app(\App\Entitlements\DrainPendingFileDeletions::class);
        $this->assertSame(0, $drainer->run());
        $this->assertDatabaseHas('pending_file_deletions', ['creator_id' => $creator->id, 'private_bytes' => 100]);
        $this->assertSame(0, $drainer->run());
        $this->assertDatabaseHas('pending_file_deletions', ['creator_id' => $creator->id, 'private_bytes' => 100]);
        $this->assertSame(1, $drainer->run());
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertReservationAllowed($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 100]);
    }

}
