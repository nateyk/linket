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

class PrivateStorageAttachmentTest extends CreatorPrivateStorageTestCase
{
    public function testExpiredReservationCountsUntilCleanupBeforeAttachingPrivateFiles(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->actingAs($creator);
        ActiveWorkspace::clearCache();
        $privateFile = $this->createFile($creator, $workspace, ['upload_type' => 'legacyPrivateFiles', 'file_size' => 60]);
        app(CreatorPrivateStorage::class)->reserve(
            new \App\Entitlements\PrivateStorageReservationData(
                new \App\Entitlements\PrivateStorageReservationOwner($creator->id, $workspace->id),
                new \App\Entitlements\PrivateStorageFileData('digitalProductFiles', 50, (string) Str::uuid()),
                new \App\Entitlements\PrivateStorageUploadData($this->testBackendId, 'tus', expiresAt: now()->subMinute()),
            ),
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
        $this->commitFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 60]);
        $privateFile = $this->createFile($creator, $workspace, ['upload_type' => 'legacyPrivateFiles', 'file_size' => 50]);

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
        $existingFile = $this->createFile($creator, $workspace, ['upload_type' => 'legacyPrivateFiles', 'file_size' => 70]);
        $product = app(DigitalProductMutationService::class)->create([
            'title' => 'Storage replacement guide',
            'price_cents' => 100,
            'file_ids' => [$existingFile->id],
        ], $creator, null);
        $replacement = $this->createFile($creator, $workspace, ['upload_type' => 'legacyPrivateFiles', 'file_size' => 30]);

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
        $privateFile = $this->createFile($creator, $workspace, ['upload_type' => 'legacyPrivateFiles', 'file_size' => 50]);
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

}
