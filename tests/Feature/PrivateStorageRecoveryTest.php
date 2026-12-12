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
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Mockery;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Tests\Feature\Support\CreatorPrivateStorageTestCase;

class PrivateStorageRecoveryTest extends CreatorPrivateStorageTestCase
{
    protected function shouldRunOutsideDatabaseTransaction(): bool
    {
        return in_array($this->name(), [
            'testS3MultipartCleanupVerifiesAbsenceAndRetriesFailures',
            'testS3SimpleCleanupRemovesAndVerifiesTheUploadDirectory',
        ], true);
    }

    public function testExpiredCleanupNeverDeletesACommittedFile(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend();
        $storageKey = (string) Str::uuid();
        $disk = Uploads::disk('digitalProductFiles', $backendId);
        $disk->put("$storageKey/$storageKey", 'buyer-retained file');
        $reservationId = $this->reserveExpiredUpload($creator, $workspace, [
            'backend_id' => $backendId,
            'storage_key' => $storageKey,
            'strategy' => 'local',
        ]);
        $this->createFile($creator, $workspace, [
            'upload_type' => 'digitalProductFiles',
            'file_size' => 100,
            'file_name' => $storageKey,
            'backend_id' => $backendId,
        ]);

        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());

        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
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
            [
                'backend_id' => $backendId,
                'storage_key' => $storageKey,
                'strategy' => 's3-multipart',
                'multipart_upload_id' => 'multipart-id',
            ],
        );
        $disk = Mockery::mock(FilesystemAdapter::class);
        $client = Mockery::mock();
        $directoryDeleteCalls = 0;
        $disk->shouldReceive('getClient')->twice()->andReturn($client);
        $disk->shouldReceive('path')->twice()->with("$storageKey/$storageKey")->andReturn("prefix/$storageKey/$storageKey");
        $disk->shouldReceive('deleteDirectory')->zeroOrMoreTimes()->with($storageKey)->andReturnUsing(
            function () use (&$directoryDeleteCalls): bool {
                $directoryDeleteCalls++;

                return true;
            },
        );
        $disk->shouldReceive('exists')->zeroOrMoreTimes()->with("$storageKey/$storageKey")->andReturn(false);
        $disk->shouldReceive('directoryExists')->zeroOrMoreTimes()->with($storageKey)->andReturn(false);
        $disk->shouldReceive('allFiles')->zeroOrMoreTimes()->with($storageKey)->andReturn([]);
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

        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertDatabaseHas('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertDatabaseMissing('file_entries', ['file_name' => $storageKey]);
        $this->assertSame(0, DB::transactionLevel());
        $this->assertSame(1, DB::table('pending_file_deletions')->where('creator_id', $creator->id)->count());

        $drainer = app(\App\Entitlements\DrainPendingFileDeletions::class);
        $this->assertSame(0, $drainer->run());
        $this->assertDatabaseHas('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertSame(1, $drainer->run());
        $this->assertSame(1, $directoryDeleteCalls);
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertSame(0, $drainer->run());
    }

    public function testS3SimpleCleanupRemovesAndVerifiesTheUploadDirectory(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $backendId = $this->configureStorageBackend('s3');
        $storageKey = (string) Str::uuid();
        $reservationId = $this->reserveExpiredUpload($creator, $workspace, [
            'backend_id' => $backendId,
            'storage_key' => $storageKey,
            'strategy' => 's3-simple',
        ]);
        $disk = Mockery::mock(FilesystemAdapter::class);
        $disk->shouldReceive('deleteDirectory')->once()->with($storageKey)->andReturn(true);
        $disk->shouldReceive('exists')->once()->with("$storageKey/$storageKey")->andReturn(false);
        $disk->shouldReceive('directoryExists')->once()->with($storageKey)->andReturn(false);
        $disk->shouldReceive('allFiles')->once()->with($storageKey)->andReturn([]);
        Storage::shouldReceive('build')->once()->andReturn($disk);

        $this->assertSame(1, app(CreatorPrivateStorage::class)->cleanExpiredReservations());
        $this->assertDatabaseMissing('creator_private_storage_reservations', ['id' => $reservationId]);
        $this->assertDatabaseHas('pending_file_deletions', ['creator_id' => $creator->id]);

        $drainer = app(\App\Entitlements\DrainPendingFileDeletions::class);
        $this->assertSame(1, $drainer->run());
        $this->assertDatabaseMissing('pending_file_deletions', ['creator_id' => $creator->id]);
        $this->assertSame(0, $drainer->run());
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

}
