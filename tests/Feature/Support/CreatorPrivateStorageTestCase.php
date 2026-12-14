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
use Common\Files\Uploads\UploadLocationFingerprint;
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
    use DatabaseTransactions {
        beginDatabaseTransaction as beginDatabaseTransactionWithTrait;
    }

    protected ?string $testStorageRoot = null;
    protected ?string $testBackendId = null;
    protected ?string $testTusUploadKey = null;
    protected ?int $testCreatorId = null;

    public function beginDatabaseTransaction(): void
    {
        if ($this->shouldRunOutsideDatabaseTransaction()) {
            return;
        }

        $this->beginDatabaseTransactionWithTrait();
    }

    protected function shouldRunOutsideDatabaseTransaction(): bool
    {
        return false;
    }

    protected function tearDown(): void
    {
        if (DB::transactionLevel() === 0 && $this->testCreatorId !== null) {
            $workspaceIds = DB::table('workspaces')
                ->where('owner_id', $this->testCreatorId)
                ->pluck('id');
            DB::table('creator_private_storage_reservations')->where('creator_id', $this->testCreatorId)->delete();
            DB::table('pending_file_deletions')->where('creator_id', $this->testCreatorId)->delete();
            DB::table('file_entries')->where('owner_id', $this->testCreatorId)->delete();
            DB::table('workspace_user')->whereIn('workspace_id', $workspaceIds)->delete();
            DB::table('workspaces')->where('owner_id', $this->testCreatorId)->delete();
            DB::table('users')->where('id', $this->testCreatorId)->delete();
        }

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
        $this->configureStorageBackend();
        settings()->set('billing.enable', false);
        config([
            'store.default_benefits' => array_merge(config('store.default_benefits'), [
                'max_private_storage_bytes' => $limit,
            ]),
        ]);

        $creator = User::factory()->create(['email_verified_at' => now()]);
        $this->testCreatorId = (int) $creator->id;
        $workspace = $creator->workspaces()->where('is_personal', true)->first()
            ?? (new CreateWorkspace())->createPersonalWorkspace($creator);

        return [$creator, $workspace];
    }

    protected function commitFile(User $creator, Workspace $workspace, array $file): FileEntry
    {
        $storage = app(CreatorPrivateStorage::class);
        $backendId = $this->testBackendId ?? $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $reservationId = $storage->reserve(
            new \App\Entitlements\PrivateStorageReservationData(
                new \App\Entitlements\PrivateStorageReservationOwner($creator->id, $workspace->id),
                new \App\Entitlements\PrivateStorageFileData($file['upload_type'], $file['file_size'], $storageKey),
                new \App\Entitlements\PrivateStorageUploadData($backendId, 'tus'),
            ),
        );

        return $storage->commit(
            $reservationId,
            new \App\Entitlements\PrivateStorageCommitData(
                uploaderId: $creator->id,
                workspaceId: $workspace->id,
                uploadType: $file['upload_type'],
                fileSize: $file['file_size'],
            ),
            fn (): FileEntry => $this->createFile(
                $creator,
                $workspace,
                [...$file, 'file_name' => $storageKey, 'backend_id' => $backendId],
            ),
        );
    }
    protected function createFile(User $creator, Workspace $workspace, array $file): FileEntry
    {
        $public = $file['public'] ?? false;
        $fileName = $file['file_name'] ?? null;
        $backendId = $file['backend_id'] ?? null;
        $uploadType = $file['upload_type'];

        return FileEntry::query()->create([
            'name' => Str::random(12).'.pdf',
            'file_name' => $fileName ?? (string) Str::uuid(),
            'mime' => $public ? 'image/png' : 'application/pdf',
            'extension' => $public ? 'png' : 'pdf',
            'file_size' => $file['file_size'],
            'type' => 'file',
            'public' => $public,
            'upload_type' => $uploadType,
            'backend_id' => $backendId,
            'storage_fingerprint' => !$public && $backendId
                ? app(UploadLocationFingerprint::class)->for($uploadType, $backendId)
                : null,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
    }

    protected function configureStorageBackend(string $type = 'local'): string
    {
        $backendId = 'priv-test';
        $this->testBackendId = $backendId;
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

    protected function reserveExpiredUpload(User $creator, Workspace $workspace, array $upload): string
    {
        return app(CreatorPrivateStorage::class)->reserve(
            new \App\Entitlements\PrivateStorageReservationData(
                new \App\Entitlements\PrivateStorageReservationOwner($creator->id, $workspace->id),
                new \App\Entitlements\PrivateStorageFileData(
                    $upload['upload_type'] ?? 'digitalProductFiles',
                    $upload['file_size'] ?? 100,
                    $upload['storage_key'],
                ),
                new \App\Entitlements\PrivateStorageUploadData(
                    $upload['backend_id'],
                    $upload['strategy'],
                    $upload['multipart_upload_id'] ?? null,
                    $upload['expires_at'] ?? now()->subMinute(),
                    $upload['tus_upload_key'] ?? null,
                ),
            ),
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

    protected function assertStorageRejected(User $creator, Workspace $workspace, array $reservation): void
    {
        try {
            $this->assertReservationAllowed($creator, $workspace, $reservation);
            $this->fail('The storage reservation should have exceeded the creator limit.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }
    }

    protected function assertReservationAllowed(User $creator, Workspace $workspace, array $reservation): void
    {
        $backendId = $this->testBackendId ?? $this->configureStorageBackend();
        $reservationId = app(CreatorPrivateStorage::class)->reserve(
            new \App\Entitlements\PrivateStorageReservationData(
                new \App\Entitlements\PrivateStorageReservationOwner($creator->id, $workspace->id),
                new \App\Entitlements\PrivateStorageFileData(
                    $reservation['upload_type'],
                    $reservation['file_size'],
                    (string) Str::uuid(),
                ),
                new \App\Entitlements\PrivateStorageUploadData($backendId, 'tus'),
            ),
        );

        $this->assertIsString($reservationId);
    }
}
