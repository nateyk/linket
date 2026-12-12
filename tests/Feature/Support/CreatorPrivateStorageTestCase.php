<?php

namespace Tests\Feature\Support;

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

abstract class CreatorPrivateStorageTestCase extends TestCase
{
    use DatabaseTransactions;

    protected ?string $testStorageRoot = null;
    protected ?string $testTusUploadKey = null;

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

    protected function creatorWithLimit(int $limit): array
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

    protected function commitFile(User $creator, Workspace $workspace, string $uploadType, int $fileSize): FileEntry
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

    protected function createFile(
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

    protected function configureStorageBackend(string $type = 'local'): string
    {
        $backendId = 'priv-test';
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

    protected function reserveExpiredUpload(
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

    protected function createCourseLesson(User $creator, Workspace $workspace): Lesson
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

    protected function stateful(): static
    {
        $token = 'test-csrf-token';

        return $this->withSession(['_token' => $token])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $token);
    }

    protected function assertStorageRejected(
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

    protected function assertReservationAllowed(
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
