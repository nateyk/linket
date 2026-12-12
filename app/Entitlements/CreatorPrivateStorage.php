<?php

namespace App\Entitlements;

use App\Models\User;
use Common\Files\FileEntry;
use Common\Files\Tus\TusCache;
use Common\Files\Tus\TusUploadLock;
use Common\Files\Uploads\Uploads;
use Common\Workspaces\Models\Workspace;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Database\Query\Builder;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use LogicException;
use RuntimeException;
use Throwable;

final class CreatorPrivateStorage
{
    private const UPLOAD_TYPES = [
        'digitalProductFiles',
        'courseVideos',
        'courseResources',
    ];

    public function reserve(
        int $uploaderId,
        ?int $workspaceId,
        string $uploadType,
        int $fileSize,
        string $storageKey,
        ?string $backendId,
        string $strategy,
        ?string $multipartUploadId = null,
        ?\DateTimeInterface $expiresAt = null,
        ?string $tusUploadKey = null,
    ): ?string {
        if (!in_array($uploadType, self::UPLOAD_TYPES, true)) {
            return null;
        }

        abort_unless($workspaceId !== null && $fileSize >= 0, 422, __('A workspace is required for private creator storage.'));

        $workspace = Workspace::query()->findOrFail($workspaceId);
        abort_unless(
            Workspace::query()->forUser($uploaderId)->whereKey($workspaceId)->exists(),
            403,
        );
        $reservationId = (string) Str::uuid();
        $expiresAt ??= now()->addHours(2);

        return DB::transaction(function () use (
            $workspace,
            $uploaderId,
            $uploadType,
            $fileSize,
            $storageKey,
            $backendId,
            $strategy,
            $multipartUploadId,
            $expiresAt,
            $tusUploadKey,
            $reservationId,
        ): string {
            $creator = User::query()->lockForUpdate()->findOrFail($workspace->owner_id);
            $this->cleanExpiredReservations($creator->id);
            $this->assertWithinLimit($creator, $fileSize);

            DB::table('creator_private_storage_reservations')->insert([
                'id' => $reservationId,
                'creator_id' => $creator->id,
                'workspace_id' => $workspace->id,
                'upload_type' => $uploadType,
                'backend_id' => $backendId,
                'storage_key' => $storageKey,
                'upload_strategy' => $strategy,
                'multipart_upload_id' => $multipartUploadId,
                'tus_upload_key' => $tusUploadKey,
                'file_size' => $fileSize,
                'expires_at' => $expiresAt,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $reservationId;
        }, 3);
    }

    public function commit(
        ?string $reservationId,
        int $uploaderId,
        int $workspaceId,
        string $uploadType,
        int $fileSize,
        callable $write,
    ): mixed {
        if (!in_array($uploadType, self::UPLOAD_TYPES, true)) {
            return $write();
        }

        return DB::transaction(function () use (
            $reservationId,
            $uploaderId,
            $workspaceId,
            $uploadType,
            $fileSize,
            $write,
        ): mixed {
            $workspace = Workspace::query()->findOrFail($workspaceId);
            abort_unless(
                Workspace::query()->forUser($uploaderId)->whereKey($workspaceId)->exists(),
                403,
            );
            $creator = User::query()->lockForUpdate()->findOrFail($workspace->owner_id);
            $reservation = $reservationId === null
                ? null
                : DB::table('creator_private_storage_reservations')
                    ->where('id', $reservationId)
                    ->lockForUpdate()
                    ->first();

            if ($reservationId !== null) {
                abort_unless($reservation !== null, 409, __('This upload reservation has expired or was already used.'));
                abort_unless(
                    (int) $reservation->creator_id === (int) $creator->id
                    && (int) $reservation->workspace_id === $workspaceId
                    && $reservation->upload_type === $uploadType
                    && (int) $reservation->file_size === $fileSize,
                    403,
                    __('This upload does not match its storage reservation.'),
                );
            }

            if ($reservation === null || now()->greaterThanOrEqualTo($reservation->expires_at)) {
                $this->cleanExpiredReservations($creator->id, $reservationId);
                $this->assertWithinLimit($creator, $fileSize, $reservationId);
            }

            $result = $write();

            if ($reservation !== null) {
                DB::table('creator_private_storage_reservations')
                    ->where('id', $reservationId)
                    ->delete();
            }

            return $result;
        }, 3);
    }

    public function release(?string $reservationId): void
    {
        if ($reservationId !== null) {
            DB::table('creator_private_storage_reservations')
                ->where('id', $reservationId)
                ->delete();
        }
    }

    public function lockForDeletion(array $fileEntryIds): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Private storage deletion locks require a transaction.');
        }

        $creatorIds = $this->privateStorageFileEntriesQuery()
            ->join('workspaces', 'workspaces.id', '=', 'file_entries.workspace_id')
            ->whereIn('file_entries.id', $fileEntryIds)
            ->orderBy('workspaces.owner_id')
            ->distinct()
            ->pluck('workspaces.owner_id');

        if ($creatorIds->isNotEmpty()) {
            User::query()
                ->whereIn('id', $creatorIds)
                ->orderBy('id')
                ->lockForUpdate()
                ->get();
        }
    }

    /**
     * Record physical deletions in the same transaction as file metadata removal.
     * Quota remains charged until the cleanup worker verifies disk deletion.
     */
    public function queueFileDeletions(Collection $entries): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Pending file deletions require a transaction.');
        }

        $privateFiles = $this->privateStorageFileEntriesQuery()
            ->join('workspaces', 'workspaces.id', '=', 'file_entries.workspace_id')
            ->whereIn('file_entries.id', $entries->pluck('id')->all())
            ->select('file_entries.id', 'workspaces.owner_id')
            ->get()
            ->keyBy('id');

        $rows = [];
        foreach ($entries as $entry) {
            if ($entry->type === 'folder') {
                continue;
            }

            $private = $privateFiles->get($entry->id);
            $rows[] = [
                'creator_id' => $private?->owner_id,
                'private_bytes' => $private ? max(0, (int) $entry->file_size) : 0,
                'file_attributes' => json_encode($entry->getAttributes(), JSON_THROW_ON_ERROR),
                'backend_fingerprint' => app(PendingDeletionBackend::class)->resolve($entry)['fingerprint'] ?? null,
                'created_at' => now(),
                'updated_at' => now(),
            ];
        }

        if ($rows !== []) {
            DB::table('pending_file_deletions')->insert($rows);
        }
    }

    public function usageBytes(User $creator): int
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Private storage attachment checks require a transaction.');
        }

        $reserved = (int) DB::table('creator_private_storage_reservations')
            ->where('creator_id', $creator->id)
            ->sum('file_size');

        return $this->usedBytes($creator->id) + $reserved;
    }

    public function assertAttachmentWithinLimit(User $creator, int $usageBeforeMutation): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Private storage attachment checks require a transaction.');
        }

        $limit = app(Entitlements::class)->limit($creator, 'max_private_storage_bytes');
        if ($limit === null) {
            return;
        }

        $usage = $this->usageBytes($creator);
        abort_if(
            $usage > $limit && $usage > $usageBeforeMutation,
            422,
            __('Uploading this file would exceed your :size private storage allowance.', [
                'size' => Entitlements::formatBytes($limit),
            ]),
        );
    }

    public function cleanExpiredReservations(?int $creatorId = null, ?string $exceptId = null): int
    {
        $query = DB::table('creator_private_storage_reservations')
            ->where('expires_at', '<=', now())
            ->orderBy('created_at');

        if ($creatorId !== null) {
            $query->where('creator_id', $creatorId);
        }
        if ($exceptId !== null) {
            $query->where('id', '!=', $exceptId);
        }

        $cleaned = 0;
        do {
            $batchCleaned = 0;
            foreach ((clone $query)->limit(100)->get() as $reservation) {
                DB::transaction(function () use ($reservation, &$batchCleaned): void {
                    User::query()->lockForUpdate()->find($reservation->creator_id);
                    $locked = DB::table('creator_private_storage_reservations')
                        ->where('id', $reservation->id)
                        ->lockForUpdate()
                        ->first();

                    if ($locked === null || now()->lessThan($locked->expires_at)) {
                        return;
                    }

                    $cleanup = function () use ($locked): bool {
                        if ($this->hasCommittedFile($locked)) {
                            throw new LogicException('An expired storage reservation references a committed file.');
                        }

                        $this->deleteAbandonedUpload($locked);
                        DB::table('creator_private_storage_reservations')
                            ->where('id', $locked->id)
                            ->delete();

                        return true;
                    };

                    // Never wait while holding the creator lock: finalization takes
                    // the upload lock first and then the creator lock.
                    $cleaned = $locked->upload_strategy === 'tus'
                        ? app(TusUploadLock::class)->run((string) $locked->tus_upload_key, $cleanup, false)
                        : $cleanup();

                    if ($cleaned) {
                        $batchCleaned++;
                    }
                }, 3);
            }
            $cleaned += $batchCleaned;
        } while ($batchCleaned === 100);

        return $cleaned;
    }

    private function assertWithinLimit(User $creator, int $fileSize, ?string $exceptReservationId = null): void
    {
        $limit = app(Entitlements::class)->limit($creator, 'max_private_storage_bytes');
        if ($limit === null) {
            return;
        }

        $query = DB::table('creator_private_storage_reservations')
            ->where('creator_id', $creator->id);
        if ($exceptReservationId !== null) {
            $query->where('id', '!=', $exceptReservationId);
        }

        $used = $this->usedBytes($creator->id);
        $reserved = (int) $query->sum('file_size');
        abort_if(
            $used + $reserved + $fileSize > $limit,
            422,
            __('Uploading this file would exceed your :size private storage allowance.', [
                'size' => Entitlements::formatBytes($limit),
            ]),
        );
    }

    private function usedBytes(int $creatorId): int
    {
        $pendingBytes = (int) DB::table('pending_file_deletions')
            ->where('creator_id', $creatorId)
            ->sum('private_bytes');

        return $pendingBytes + (int) $this->privateStorageFileEntriesQuery()
            ->whereExists(function (Builder $query) use ($creatorId): void {
                $query->selectRaw('1')
                    ->from('workspaces')
                    ->whereColumn('workspaces.id', 'file_entries.workspace_id')
                    ->where('workspaces.owner_id', $creatorId);
            })
            ->sum('file_entries.file_size');
    }

    private function privateStorageFileEntriesQuery(): Builder
    {
        $digitalProductFiles = DB::table('digital_product_files')
            ->select('file_entry_id');
        $soldFiles = DB::table('download_entitlements')
            ->select('file_entry_id');
        $courseVideos = DB::table('course_lessons')
            ->whereNotNull('video_file_entry_id')
            ->select('video_file_entry_id');
        $courseResources = DB::table('course_lesson_resources')
            ->select('file_entry_id');

        return DB::table('file_entries')
            ->where('file_entries.public', false)
            ->where(function (Builder $query) use ($digitalProductFiles, $soldFiles, $courseVideos, $courseResources): void {
                $query->whereIn('file_entries.upload_type', self::UPLOAD_TYPES)
                    ->orWhereIn('file_entries.id', $digitalProductFiles)
                    ->orWhereIn('file_entries.id', $soldFiles)
                    ->orWhereIn('file_entries.id', $courseVideos)
                    ->orWhereIn('file_entries.id', $courseResources);
            });
    }

    private function deleteAbandonedUpload(object $reservation): void
    {
        abort_unless($reservation->backend_id && $reservation->storage_key, 500, 'Cannot reconcile an abandoned upload without its storage backend and key.');
        $backend = Uploads::backend($reservation->backend_id);
        abort_unless($backend !== null, 500, 'Cannot reconcile an abandoned upload with an unavailable storage backend.');
        $disk = Uploads::disk($reservation->upload_type, $backend);
        $storagePath = $reservation->storage_key.'/'.$reservation->storage_key;

        if ($reservation->upload_strategy === 'tus') {
            $this->deleteTusTemporaryFile($reservation);
        } elseif ($reservation->upload_strategy === 's3-multipart') {
            abort_unless($backend->isS3(), 500, 'A multipart upload reservation does not reference an S3 backend.');
            abort_unless($reservation->multipart_upload_id, 500, 'Cannot reconcile an abandoned multipart upload without its upload ID.');
            abort_unless($backend->bucket(), 500, 'Cannot reconcile an abandoned multipart upload without its bucket.');
            abort_unless($disk instanceof FilesystemAdapter, 500, 'Cannot verify an abandoned multipart upload on this storage backend.');
            $this->abortAndVerifyMultipartUpload(
                $disk,
                (string) $backend->bucket(),
                $disk->path($storagePath),
                $reservation->multipart_upload_id,
            );
        } elseif (!in_array($reservation->upload_strategy, ['local', 's3-simple'], true)) {
            throw new RuntimeException('Cannot reconcile an abandoned upload with an unsupported strategy.');
        } elseif ($reservation->upload_strategy === 's3-simple') {
            abort_unless($backend->isS3(), 500, 'A direct S3 upload reservation does not reference an S3 backend.');
        }

        $this->deleteAndVerifyBackendDirectory($disk, $reservation->storage_key, $storagePath);
    }

    private function hasCommittedFile(object $reservation): bool
    {
        return DB::table('file_entries')
            ->where('backend_id', $reservation->backend_id)
            ->where('file_name', $reservation->storage_key)
            ->exists();
    }

    private function deleteTusTemporaryFile(object $reservation): void
    {
        abort_unless(
            is_string($reservation->tus_upload_key) && Str::isUuid($reservation->tus_upload_key),
            500,
            'Cannot reconcile an abandoned TUS upload without its upload key.',
        );

        $uploadKey = $reservation->tus_upload_key;
        $path = storage_path('tus/'.$uploadKey);

        if (File::exists($path) && !File::delete($path)) {
            throw new RuntimeException('The abandoned TUS upload could not be removed.');
        }
        abort_if(
            File::exists($path),
            500,
            'The abandoned TUS upload could not be verified as removed.',
        );

        $cache = new TusCache();
        if ($cache->get($uploadKey) !== null && !$cache->delete($uploadKey)) {
            throw new RuntimeException('The abandoned TUS upload cache could not be removed.');
        }
    }

    private function abortAndVerifyMultipartUpload(
        FilesystemAdapter $disk,
        string $bucket,
        string $key,
        string $uploadId,
    ): void {
        $client = $disk->getClient();
        $multipartUpload = [
            'Bucket' => $bucket,
            'Key' => $key,
            'UploadId' => $uploadId,
        ];

        try {
            $client->abortMultipartUpload($multipartUpload);
        } catch (Throwable $exception) {
            if (!$this->isNoSuchUpload($exception)) {
                throw $exception;
            }
        }

        try {
            $client->listParts($multipartUpload);
        } catch (Throwable $exception) {
            if ($this->isNoSuchUpload($exception)) {
                return;
            }
            throw $exception;
        }

        throw new RuntimeException('The abandoned multipart upload is still present in storage.');
    }

    private function isNoSuchUpload(Throwable $exception): bool
    {
        return method_exists($exception, 'getAwsErrorCode')
            && $exception->getAwsErrorCode() === 'NoSuchUpload';
    }

    private function deleteAndVerifyBackendDirectory(Filesystem $disk, string $directory, string $filePath): void
    {
        if ($disk->deleteDirectory($directory) === false) {
            throw new RuntimeException('Abandoned upload data could not be removed from storage.');
        }

        abort_if(
            $disk->exists($filePath)
            || $disk->directoryExists($directory)
            || $disk->allFiles($directory) !== [],
            500,
            'Abandoned upload data could not be verified as removed from storage.',
        );
    }
}
