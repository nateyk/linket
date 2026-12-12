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

}
