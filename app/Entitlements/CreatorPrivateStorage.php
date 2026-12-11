<?php

namespace App\Entitlements;

use App\Models\User;
use Common\Files\Uploads\Uploads;
use Common\Workspaces\Models\Workspace;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use LogicException;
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

    public function usageBytes(User $creator): int
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('Private storage attachment checks require a transaction.');
        }

        $reserved = (int) DB::table('creator_private_storage_reservations')
            ->where('creator_id', $creator->id)
            ->where('expires_at', '>', now())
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

                    $this->deleteAbandonedUpload($locked);
                    DB::table('creator_private_storage_reservations')
                        ->where('id', $locked->id)
                        ->delete();
                    $batchCleaned++;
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
            ->where('creator_id', $creator->id)
            ->where('expires_at', '>', now());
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
        if ($reservation->upload_strategy === 'tus') {
            return;
        }

        abort_unless($reservation->backend_id && $reservation->storage_key, 500, 'Cannot reconcile an abandoned upload without its storage backend and key.');
        $backend = Uploads::backend($reservation->backend_id);
        abort_unless($backend !== null, 500, 'Cannot reconcile an abandoned upload with an unavailable storage backend.');
        $disk = Uploads::disk($reservation->upload_type, $backend);

        if ($reservation->upload_strategy === 's3-multipart' && $reservation->multipart_upload_id !== null) {
            try {
                $disk->getClient()->abortMultipartUpload([
                    'Bucket' => $backend->bucket(),
                    'Key' => $disk->path($reservation->storage_key.'/'.$reservation->storage_key),
                    'UploadId' => $reservation->multipart_upload_id,
                ]);
            } catch (Throwable $exception) {
                if (!method_exists($exception, 'getAwsErrorCode') || $exception->getAwsErrorCode() !== 'NoSuchUpload') {
                    throw $exception;
                }
            }
        }

        $disk->deleteDirectory($reservation->storage_key);
        abort_if(
            $disk->exists($reservation->storage_key.'/'.$reservation->storage_key),
            500,
            'Abandoned upload data could not be removed from storage.',
        );
    }
}
