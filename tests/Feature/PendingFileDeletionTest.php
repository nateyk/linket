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

class PendingFileDeletionTest extends TestCase
{
    use DatabaseTransactions {
        beginDatabaseTransaction as beginDatabaseTransactionWithTrait;
    }

    private ?string $testStorageRoot = null;
    private ?string $testTusUploadKey = null;
    private ?int $testCreatorId = null;

    public function beginDatabaseTransaction(): void
    {
        if (in_array($this->name(), [
            'testPendingDeletionRetainsBytesUntilVerifiedAndSurvivesRollback',
            'testPendingDeletionDoesNotRemoveAReusedLiveStoragePath',
            'testPendingDeletionFailsClosedWhenBackendRootChanges',
        ], true)) {
            return;
        }

        $this->beginDatabaseTransactionWithTrait();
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

    public function testPendingDeletionRetainsBytesUntilVerifiedAndSurvivesRollback(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $disk = Uploads::disk('digitalProductFiles', $backendId);
        $disk->put("$storageKey/$storageKey", str_repeat('x', 100));
        $file = $this->createFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 100, 'file_name' => $storageKey, 'backend_id' => $backendId]);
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
        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 1]);

        $this->assertSame(1, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertFalse($disk->exists("$storageKey/$storageKey"));
        $this->assertReservationAllowed($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 1]);
        $this->assertSame(0, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
    }

    public function testLegacyPrivateFilesStillDeleteFromTheirResolvedDisk(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $storageKey = (string) Str::uuid();
        $entry = $this->createFile($creator, $workspace, [
            'file_name' => $storageKey,
            'file_size' => 10,
            'upload_type' => null,
        ]);
        $disk = $entry->getDisk();
        $disk->put("{$storageKey}/{$storageKey}", 'legacy private file');

        app(\Common\Files\Actions\Deletion\PermanentlyDeleteEntries::class)->execute([$entry->id]);

        $this->assertDatabaseMissing('file_entries', ['id' => $entry->id]);
        $this->assertFalse($disk->exists("{$storageKey}/{$storageKey}"));
    }

    public function testPendingDeletionDoesNotRemoveAReusedLiveStoragePath(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(200);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $disk = Uploads::disk('digitalProductFiles', $backendId);
        $disk->put("$storageKey/$storageKey", 'buyer file');
        $first = $this->createFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 50, 'file_name' => $storageKey, 'backend_id' => $backendId]);
        app(\Common\Files\Actions\Deletion\PermanentlyDeleteEntries::class)->execute([$first->id]);
        $this->createFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 50, 'file_name' => $storageKey, 'backend_id' => $backendId]);

        $this->assertSame(1, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertTrue($disk->exists("$storageKey/$storageKey"));
    }

    public function testReservedAndPendingPathsCannotBeReused(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $storage = app(CreatorPrivateStorage::class);
        $reservationId = $storage->reserve(
            new \App\Entitlements\PrivateStorageReservationData(
                new \App\Entitlements\PrivateStorageReservationOwner($creator->id, $workspace->id),
                new \App\Entitlements\PrivateStorageFileData('digitalProductFiles', 100, $storageKey),
                new \App\Entitlements\PrivateStorageUploadData($backendId, 'local'),
            ),
        );

        try {
            $storage->reserve(new \App\Entitlements\PrivateStorageReservationData(
                new \App\Entitlements\PrivateStorageReservationOwner($creator->id, $workspace->id),
                new \App\Entitlements\PrivateStorageFileData('digitalProductFiles', 1, $storageKey),
                new \App\Entitlements\PrivateStorageUploadData($backendId, 'local'),
            ));
            $this->fail('An active reservation must own its storage path.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(409, $exception->getStatusCode());
        }

        $storage->release($reservationId);
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertDatabaseHas('pending_file_deletions', [
            'creator_id' => $creator->id,
            'private_bytes' => 100,
        ]);

        try {
            $storage->reserve(new \App\Entitlements\PrivateStorageReservationData(
                new \App\Entitlements\PrivateStorageReservationOwner($creator->id, $workspace->id),
                new \App\Entitlements\PrivateStorageFileData('digitalProductFiles', 1, $storageKey),
                new \App\Entitlements\PrivateStorageUploadData($backendId, 'local'),
            ));
            $this->fail('A pending deletion must keep ownership of its storage path.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(409, $exception->getStatusCode());
        }
    }
    public function testPendingDeletionFailsClosedWhenBackendRootChanges(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $disk = Uploads::disk('digitalProductFiles', $backendId);
        $disk->put("$storageKey/$storageKey", str_repeat('x', 100));
        $file = $this->createFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 100, 'file_name' => $storageKey, 'backend_id' => $backendId]);
        app(\Common\Files\Actions\Deletion\PermanentlyDeleteEntries::class)->execute([$file->id]);
        $originalBackends = settings('uploading.backends');
        $replacementRoot = storage_path('framework/testing/private-storage-replaced-'.Str::uuid());
        settings()->set('uploading.backends', [[...$originalBackends[0], 'root' => $replacementRoot]]);

        $this->assertSame(0, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
        $this->assertDatabaseHas('pending_file_deletions', [
            'creator_id' => $creator->id,
            'private_bytes' => 100,
        ]);
        $this->assertTrue($disk->exists("$storageKey/$storageKey"));
        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 1]);

        settings()->set('uploading.backends', $originalBackends);
        $this->assertSame(1, app(\App\Entitlements\DrainPendingFileDeletions::class)->run());
        $this->assertFalse($disk->exists("$storageKey/$storageKey"));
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
        $this->testCreatorId = (int) $creator->id;
        $workspace = $creator->workspaces()->where('is_personal', true)->first()
            ?? (new CreateWorkspace())->createPersonalWorkspace($creator);

        return [$creator, $workspace];
    }

    private function createFile(User $creator, Workspace $workspace, array $file): FileEntry
    {
        $public = $file['public'] ?? false;
        $fileName = $file['file_name'] ?? null;
        $backendId = $file['backend_id'] ?? null;

        return FileEntry::query()->create([
            'name' => Str::random(12).'.pdf',
            'file_name' => $fileName ?? (string) Str::uuid(),
            'mime' => $public ? 'image/png' : 'application/pdf',
            'extension' => $public ? 'png' : 'pdf',
            'file_size' => $file['file_size'],
            'type' => 'file',
            'public' => $public,
            'upload_type' => $file['upload_type'],
            'backend_id' => $backendId,
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
    }

    private function configureStorageBackend(string $type = 'local'): string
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

    private function assertStorageRejected(User $creator, Workspace $workspace, array $reservation): void
    {
        try {
            $this->assertReservationAllowed($creator, $workspace, $reservation);
            $this->fail('The storage reservation should have exceeded the creator limit.');
        } catch (HttpExceptionInterface $exception) {
            $this->assertSame(422, $exception->getStatusCode());
        }
    }

    private function assertReservationAllowed(User $creator, Workspace $workspace, array $reservation): void
    {
        $backendId = settings('uploading.backends')[0]['id'] ?? $this->configureStorageBackend();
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
