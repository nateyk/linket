<?php

namespace App\Entitlements;

use App\Models\User;
use Common\Files\FileEntry;
use Common\Files\Tus\TusUploadLock;
use Common\Files\Uploads\UploadBackend;
use Common\Files\Uploads\UploadLocationFingerprint;
use Common\Files\Uploads\UploadType;
use Common\Files\Uploads\Uploads;
use Common\Workspaces\Models\Workspace;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use LogicException;

final class CreatorPrivateStorage
{
    private const UPLOAD_TYPES = [
        'digitalProductFiles',
        'courseVideos',
        'courseResources',
    ];

    public function reserve(PrivateStorageReservationData $data): ?string
    {
        if (!in_array($data->uploadType, self::UPLOAD_TYPES, true)) {
            return null;
        }

        abort_unless(
            $data->workspaceId !== null && $data->fileSize >= 0,
            422,
            __('A workspace is required for private creator storage.'),
        );

        [$backend, $locationFingerprint, $storageKeyHash] = $this->resolveIdentity(
            $data->uploadType,
            $data->backendId,
            $data->storageKey,
        );
        $workspace = Workspace::query()->findOrFail($data->workspaceId);
        abort_unless(
            Workspace::query()->forUser($data->uploaderId)->whereKey($data->workspaceId)->exists(),
            403,
        );

        $reservationId = (string) Str::uuid();
        $expiresAt = $data->expiresAt ?? now()->addHours(2);

        return DB::transaction(function () use (
            $data,
            $workspace,
            $backend,
            $locationFingerprint,
            $storageKeyHash,
            $expiresAt,
            $reservationId,
        ): string {
            $creator = User::query()->lockForUpdate()->findOrFail($workspace->owner_id);
            $this->assertStorageKeyAvailable(
                $backend->id,
                $locationFingerprint,
                $data->storageKey,
                $storageKeyHash,
            );
            $this->assertWithinLimit($creator, $data->fileSize);

            DB::table('creator_private_storage_reservations')->insert([
                'id' => $reservationId,
                'creator_id' => $creator->id,
                'workspace_id' => $workspace->id,
                'upload_type' => $data->uploadType,
                'backend_id' => $backend->id,
                'storage_key' => $data->storageKey,
                'location_fingerprint' => $locationFingerprint,
                'storage_key_hash' => $storageKeyHash,
                'upload_strategy' => $data->strategy,
                'multipart_upload_id' => $data->multipartUploadId,
                'tus_upload_key' => $data->tusUploadKey,
                'file_size' => $data->fileSize,
                'expires_at' => $expiresAt,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            return $reservationId;
        }, 3);
    }
    public function commit(
        ?string $reservationId,
        PrivateStorageCommitData $data,
        callable $write,
    ): mixed {
        if (!in_array($data->uploadType, self::UPLOAD_TYPES, true)) {
            return $write();
        }

        abort_unless($reservationId !== null, 409, __('This private upload has no storage reservation.'));

        return DB::transaction(function () use ($reservationId, $data, $write): FileEntry {
            $workspace = Workspace::query()->findOrFail($data->workspaceId);
            abort_unless(
                Workspace::query()->forUser($data->uploaderId)->whereKey($data->workspaceId)->exists(),
                403,
            );
            $creator = User::query()->lockForUpdate()->findOrFail($workspace->owner_id);
            $reservation = DB::table('creator_private_storage_reservations')
                ->where('id', $reservationId)
                ->lockForUpdate()
                ->first();

            abort_unless($reservation !== null, 409, __('This upload reservation has expired or was already used.'));
            $this->assertReservationMatches($reservation, $creator, $data);
            $this->assertReservationLocationCurrent($reservation);

            if (now()->greaterThanOrEqualTo($reservation->expires_at)) {
                $this->assertWithinLimit($creator, $data->fileSize, $reservationId);
            }

            $result = $write();
            abort_unless($result instanceof FileEntry, 500, 'A private storage commit must create a file entry.');
            $this->assertCommittedEntryMatches($reservation, $result);

            DB::table('creator_private_storage_reservations')
                ->where('id', $reservationId)
                ->delete();

            return $result;
        }, 3);
    }
    public function release(?string $reservationId): void
    {
        if ($reservationId === null) {
            return;
        }

        DB::transaction(function () use ($reservationId): void {
            $this->releaseReservationWithinTransaction($reservationId);
        }, 3);
    }

    private function releaseReservationWithinTransaction(string $reservationId): void
    {
        $reservation = $this->lockReservationForRelease($reservationId);
        if ($reservation === null || !$this->hasCleanableIdentity($reservation)) {
            return;
        }

        if ($this->hasCommittedFile($reservation)) {
            DB::table('creator_private_storage_reservations')->where('id', $reservationId)->delete();

            return;
        }

        app(PendingFileDeletionQueue::class)->enqueueReservation($reservation);
        DB::table('creator_private_storage_reservations')->where('id', $reservationId)->delete();
    }

    private function lockReservationForRelease(string $reservationId): ?object
    {
        $snapshot = DB::table('creator_private_storage_reservations')
            ->where('id', $reservationId)
            ->first();
        if ($snapshot === null) {
            return null;
        }

        User::query()->whereKey($snapshot->creator_id)->lockForUpdate()->first();

        return DB::table('creator_private_storage_reservations')
            ->where('id', $reservationId)
            ->lockForUpdate()
            ->first();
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

    public function queueFileDeletions(iterable $entries): void
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Private file deletion queues require a transaction.');
        }

        foreach ($entries as $entry) {
            if (!$this->isQueueablePrivateFile($entry)) {
                continue;
            }

            $this->queuePrivateFileDeletion($entry);
        }
    }

    private function isQueueablePrivateFile(mixed $entry): bool
    {
        return $entry instanceof FileEntry
            && !$entry->public
            && $entry->type !== 'folder'
            && (bool) $entry->upload_type
            && (bool) $entry->backend_id
            && Uploads::type($entry->upload_type) !== null;
    }

    private function queuePrivateFileDeletion(FileEntry $entry): void
    {
        $tracked = $this->privateStorageFileEntriesQuery()
            ->where('file_entries.id', $entry->id)
            ->exists();

        app(PendingFileDeletionQueue::class)->enqueueFileEntry($entry, $tracked ? (int) $entry->file_size : 0);
    }

    public function usageBytes(User $creator): int
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Private storage attachment checks require a transaction.');
        }

        $reserved = (int) DB::table('creator_private_storage_reservations')
            ->where('creator_id', $creator->id)
            ->sum('file_size');
        $pending = (int) DB::table('pending_file_deletions')
            ->where('creator_id', $creator->id)
            ->sum('private_bytes');

        return $this->usedBytes($creator->id) + $reserved + $pending;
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
            ->orderBy('id');

        if ($creatorId !== null) {
            $query->where('creator_id', $creatorId);
        }
        if ($exceptId !== null) {
            $query->where('id', '!=', $exceptId);
        }

        $cleaned = 0;
        $lastId = '';
        do {
            $batch = (clone $query)
                ->where('id', '>', $lastId)
                ->limit(100)
                ->get();
            if ($batch->isEmpty()) {
                break;
            }

            foreach ($batch as $reservation) {
                $lastId = (string) $reservation->id;
                $cleaned += (int) $this->cleanExpiredReservation($reservation);
            }
        } while ($batch->count() === 100);

        return $cleaned;
    }

    private function cleanExpiredReservation(object $reservation): bool
    {
        if ($reservation->upload_strategy !== 'tus') {
            return $this->cleanExpiredReservationRecord($reservation);
        }

        $uploadKey = $reservation->tus_upload_key ?? null;
        if (!is_string($uploadKey) || !Str::isUuid($uploadKey)) {
            return false;
        }

        return app(TusUploadLock::class)->run(
            $uploadKey,
            fn (): bool => $this->cleanExpiredReservationRecord($reservation),
            wait: false,
        ) === true;
    }

    private function cleanExpiredReservationRecord(object $reservation): bool
    {
        return DB::transaction(
            fn (): bool => $this->cleanExpiredReservationWithinTransaction($reservation),
            3,
        );
    }

    private function cleanExpiredReservationWithinTransaction(object $reservation): bool
    {
        $snapshot = DB::table('creator_private_storage_reservations')
            ->where('id', $reservation->id)
            ->first();
        if ($snapshot === null) {
            return false;
        }

        User::query()->whereKey($snapshot->creator_id)->lockForUpdate()->first();
        $locked = DB::table('creator_private_storage_reservations')
            ->where('id', $reservation->id)
            ->lockForUpdate()
            ->first();

        if ($locked === null) {
            return false;
        }
        if (now()->lessThan($locked->expires_at)) {
            return false;
        }
        if (!$this->hasCleanableIdentity($locked)) {
            return false;
        }
        if ($this->hasCommittedFile($locked)) {
            DB::table('creator_private_storage_reservations')->where('id', $locked->id)->delete();

            return true;
        }

        app(PendingFileDeletionQueue::class)->enqueueReservation($locked);
        DB::table('creator_private_storage_reservations')->where('id', $locked->id)->delete();

        return true;
    }

    private function hasCleanableIdentity(object $reservation): bool
    {
        if (!$reservation->backend_id || !$reservation->storage_key) {
            return false;
        }

        return $reservation->upload_strategy !== 'tus'
            || (is_string($reservation->tus_upload_key) && Str::isUuid($reservation->tus_upload_key));
    }

    private function assertReservationMatches(
        object $reservation,
        User $creator,
        PrivateStorageCommitData $data,
    ): void {
        abort_unless(
            (int) $reservation->creator_id === (int) $creator->id
            && (int) $reservation->workspace_id === $data->workspaceId
            && $reservation->upload_type === $data->uploadType
            && (int) $reservation->file_size === $data->fileSize,
            403,
            __('This upload does not match its storage reservation.'),
        );
    }
    private function assertReservationLocationCurrent(object $reservation): void
    {
        $fingerprint = app(UploadLocationFingerprint::class)->for(
            (string) $reservation->upload_type,
            (string) $reservation->backend_id,
        );

        abort_unless(
            hash_equals((string) $reservation->location_fingerprint, $fingerprint),
            409,
            __('The private storage location changed during this upload.'),
        );
    }
    private function assertCommittedEntryMatches(object $reservation, FileEntry $entry): void
    {
        abort_unless(
            (string) $entry->backend_id === (string) $reservation->backend_id
            && (string) $entry->file_name === (string) $reservation->storage_key
            && (string) $entry->upload_type === (string) $reservation->upload_type
            && (string) $entry->storage_fingerprint === (string) $reservation->location_fingerprint
            && hash_equals((string) $reservation->storage_key_hash, hash('sha256', (string) $entry->file_name)),
            409,
            __('The stored file does not match its private storage reservation.'),
        );
    }

    private function hasCommittedFile(object $reservation): bool
    {
        return DB::table('file_entries')
            ->where('backend_id', $reservation->backend_id)
            ->where('file_name', $reservation->storage_key)
            ->where('public', false)
            ->where('upload_type', $reservation->upload_type)
            ->where(function (Builder $query) use ($reservation): void {
                $query->where('storage_fingerprint', $reservation->location_fingerprint)
                    ->orWhereNull('storage_fingerprint');
            })
            ->exists();
    }

    private function assertStorageKeyAvailable(
        string $backendId,
        string $locationFingerprint,
        string $storageKey,
        string $storageKeyHash,
    ): void {
        $reserved = DB::table('creator_private_storage_reservations')
            ->where(function (Builder $query) use ($backendId, $locationFingerprint, $storageKey, $storageKeyHash): void {
                $query->where(function (Builder $identity) use ($locationFingerprint, $storageKeyHash): void {
                    $identity->where('location_fingerprint', $locationFingerprint)
                        ->where('storage_key_hash', $storageKeyHash);
                })->orWhere(function (Builder $legacy) use ($backendId, $storageKey): void {
                    $legacy->where('backend_id', $backendId)
                        ->where('storage_key', $storageKey);
                });
            })
            ->exists();
        abort_if($reserved, 409, __('This storage path is already reserved.'));

        $pending = DB::table('pending_file_deletions')
            ->where('location_fingerprint', $locationFingerprint)
            ->where('storage_key_hash', $storageKeyHash)
            ->exists();
        abort_if($pending, 409, __('This storage path is still being cleaned up.'));

        $fileExists = DB::table('file_entries')
            ->where('file_name', $storageKey)
            ->where(function (Builder $query) use ($backendId, $locationFingerprint): void {
                $query->where('backend_id', $backendId)
                    ->orWhere('storage_fingerprint', $locationFingerprint);
            })
            ->exists();
        abort_if($fileExists, 409, __('This storage path is already assigned to a file.'));
    }

    private function resolveIdentity(string $uploadType, ?string $backendId, string $storageKey): array
    {
        $this->assertValidStoragePath($backendId, $storageKey);
        [$type, $backend] = $this->resolveConfiguredIdentity($uploadType, $backendId);
        $fingerprint = app(UploadLocationFingerprint::class)->for($type, $backend);

        return [$backend, $fingerprint, hash('sha256', $storageKey)];
    }

    private function assertValidStoragePath(?string $backendId, string $storageKey): void
    {
        abort_unless(
            $backendId !== null
            && $backendId !== ''
            && $storageKey !== ''
            && strlen($storageKey) <= 1024
            && !str_contains($storageKey, '..')
            && !str_contains($storageKey, '/')
            && !str_contains($storageKey, '\\'),
            422,
            __('A valid backend and storage key are required for private creator storage.'),
        );
    }

    private function resolveConfiguredIdentity(string $uploadType, string $backendId): array
    {
        $type = Uploads::type($uploadType);
        $backend = Uploads::backend($backendId);
        abort_unless($type instanceof UploadType && $backend instanceof UploadBackend, 422, __('The private storage backend is unavailable.'));
        $this->assertBackendEnabledForType($backendId, $type);

        return [$type, $backend];
    }

    private function assertBackendEnabledForType(string $backendId, UploadType $type): void
    {
        abort_unless(in_array($backendId, $type->backendIds, true), 422, __('The backend is not enabled for this upload type.'));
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
        $pending = (int) DB::table('pending_file_deletions')
            ->where('creator_id', $creator->id)
            ->sum('private_bytes');
        abort_if(
            $used + $reserved + $pending + $fileSize > $limit,
            422,
            __('Uploading this file would exceed your :size private storage allowance.', [
                'size' => Entitlements::formatBytes($limit),
            ]),
        );
    }

    private function usedBytes(int $creatorId): int
    {
        return (int) $this->privateStorageFileEntriesQuery()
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
        $digitalProductFiles = DB::table('digital_product_files')->select('file_entry_id');
        $soldFiles = DB::table('download_entitlements')->select('file_entry_id');
        $courseVideos = DB::table('course_lessons')
            ->whereNotNull('video_file_entry_id')
            ->select('video_file_entry_id');
        $courseResources = DB::table('course_lesson_resources')->select('file_entry_id');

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
}
