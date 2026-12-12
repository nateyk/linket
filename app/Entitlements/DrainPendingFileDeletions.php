<?php

namespace App\Entitlements;

use App\Models\User;
use Common\Files\FileEntry;
use Common\Files\Tus\TusCache;
use Common\Files\Tus\TusUploadLock;
use Common\Files\Uploads\UploadLocationFingerprint;
use Common\Files\Uploads\Uploads;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use LogicException;
use RuntimeException;
use Throwable;

final class DrainPendingFileDeletions
{
    public function run(int $limit = 100): int
    {
        if (DB::transactionLevel() !== 0) {
            throw new LogicException('Pending file deletions cannot be drained inside an existing transaction.');
        }

        $rows = DB::table('pending_file_deletions')
            ->orderBy('updated_at')
            ->orderBy('id')
            ->limit($limit)
            ->get();
        $resolved = 0;

        foreach ($rows as $row) {
            try {
                $resolved += (int) $this->processSnapshot($row);
            } catch (Throwable $exception) {
                DB::table('pending_file_deletions')
                    ->where('id', $row->id)
                    ->update(['updated_at' => now()]);
                report($exception);
            }
        }

        return $resolved;
    }

    private function processSnapshot(object $row): bool
    {
        $attributes = json_decode($row->file_attributes, true, 512, JSON_THROW_ON_ERROR);
        if (($attributes['kind'] ?? null) === 'upload'
            && ($attributes['upload_strategy'] ?? null) === 'tus') {
            $uploadKey = $attributes['tus_upload_key'] ?? null;
            if (!is_string($uploadKey) || !Str::isUuid($uploadKey)) {
                throw new RuntimeException('A pending resumable upload has an invalid upload key.');
            }

            return app(TusUploadLock::class)->run(
                $uploadKey,
                fn (): bool => $this->processLocked((int) $row->id),
                wait: false,
            ) === true;
        }

        return $this->processLocked((int) $row->id);
    }

    private function processLocked(int $id): bool
    {
        return DB::transaction(function () use ($id): bool {
            $snapshot = DB::table('pending_file_deletions')->where('id', $id)->first();
            if ($snapshot === null) {
                return false;
            }
            if ($snapshot->creator_id !== null) {
                User::query()->whereKey($snapshot->creator_id)->lockForUpdate()->first();
            }

            $pending = DB::table('pending_file_deletions')
                ->where('id', $id)
                ->lockForUpdate()
                ->first();
            if ($pending === null) {
                return false;
            }

            $attributes = json_decode($pending->file_attributes, true, 512, JSON_THROW_ON_ERROR);
            $identity = $this->resolveIdentity($pending, $attributes);
            if ($this->hasActiveReservation($identity)) {
                return false;
            }

            if ($this->hasLiveFileClaim($identity)) {
                DB::table('pending_file_deletions')->where('id', $pending->id)->delete();

                return true;
            }

            $this->deleteStorage($identity, $attributes);
            DB::table('pending_file_deletions')->where('id', $pending->id)->delete();

            return true;
        }, 3);
    }

    private function resolveIdentity(object $pending, array $attributes): array
    {
        [$typeName, $storageKey] = $this->extractStorageTarget($attributes);
        [$backendId, $fingerprint, $storageKeyHash] = $this->validatePendingIdentity($pending, $storageKey);
        [$type, $backend] = $this->resolveConfiguredStorage($typeName, $backendId, $fingerprint);

        return [
            'backend_id' => $backendId,
            'fingerprint' => $fingerprint,
            'storage_key_hash' => $storageKeyHash,
            'storage_key' => $storageKey,
            'type' => $type,
            'backend' => $backend,
        ];
    }

    private function extractStorageTarget(array $attributes): array
    {
        return [$this->requiredUploadType($attributes), $this->requiredStorageKey($attributes)];
    }

    private function requiredUploadType(array $attributes): string
    {
        $typeName = $attributes['upload_type'] ?? null;
        if (!is_string($typeName)) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }

        return $typeName;
    }

    private function requiredStorageKey(array $attributes): string
    {
        $storageKey = $attributes['storage_key'] ?? null;
        if (!is_string($storageKey) || !$this->isSafeStorageKey($storageKey)) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }

        return $storageKey;
    }

    private function validatePendingIdentity(object $pending, string $storageKey): array
    {
        $backendId = $this->requiredPendingBackendId($pending);
        $fingerprint = $this->requiredPendingFingerprint($pending);
        $storageKeyHash = hash('sha256', $storageKey);
        if (!hash_equals((string) $pending->storage_key_hash, $storageKeyHash)) {
            throw new RuntimeException('A pending deletion has incomplete storage identity data.');
        }

        return [$backendId, $fingerprint, $storageKeyHash];
    }

    private function requiredPendingBackendId(object $pending): string
    {
        $backendId = (string) ($pending->backend_id ?? '');
        if ($backendId === '') {
            throw new RuntimeException('A pending deletion has incomplete storage identity data.');
        }

        return $backendId;
    }

    private function requiredPendingFingerprint(object $pending): string
    {
        $fingerprint = (string) ($pending->location_fingerprint ?? '');
        if ($fingerprint === '') {
            throw new RuntimeException('A pending deletion has incomplete storage identity data.');
        }

        return $fingerprint;
    }

    private function resolveConfiguredStorage(string $typeName, string $backendId, string $fingerprint): array
    {
        $backend = Uploads::backend($backendId);
        $type = Uploads::type($typeName);
        if ($backend === null || $type === null) {
            throw new RuntimeException('The pending deletion storage backend is unavailable.');
        }

        $currentFingerprint = app(UploadLocationFingerprint::class)->for($type, $backend);
        if (!hash_equals($fingerprint, $currentFingerprint)) {
            throw new RuntimeException('The configured storage location changed; pending deletion is retained.');
        }

        return [$type, $backend];
    }

    private function hasActiveReservation(array $identity): bool
    {
        return DB::table('creator_private_storage_reservations')
            ->where(function ($query) use ($identity): void {
                $query->where(function ($exact) use ($identity): void {
                    $exact->where('location_fingerprint', $identity['fingerprint'])
                        ->where('storage_key_hash', $identity['storage_key_hash']);
                })->orWhere(function ($legacy) use ($identity): void {
                    $legacy->where('backend_id', $identity['backend_id'])
                        ->where('storage_key', $identity['storage_key']);
                });
            })
            ->exists();
    }

    private function hasLiveFileClaim(array $identity): bool
    {
        return DB::table('file_entries')
            ->where('file_name', $identity['storage_key'])
            ->where('public', false)
            ->where(function ($query) use ($identity): void {
                $query->where('storage_fingerprint', $identity['fingerprint'])
                    ->orWhere(function ($unknown) use ($identity): void {
                        $unknown->where('backend_id', $identity['backend_id'])
                            ->whereNull('storage_fingerprint');
                    });
            })
            ->exists();
    }

    private function deleteStorage(array $identity, array $attributes): void
    {
        $kind = $attributes['kind'] ?? null;
        if ($kind === 'upload') {
            $this->deleteAbandonedUpload($identity, $attributes);
            return;
        }
        if ($kind !== 'file') {
            throw new RuntimeException('A pending deletion has an unsupported record type.');
        }

        $disk = Uploads::disk($identity['type'], $identity['backend']);
        $this->deleteAndVerifyDirectory($disk, $identity['storage_key']);
    }

    private function deleteAbandonedUpload(array $identity, array $attributes): void
    {
        $strategy = $this->pendingUploadStrategy($attributes);
        $this->deleteTusStateIfNeeded($strategy, $attributes);

        $disk = Uploads::disk($identity['type'], $identity['backend']);
        $directory = $identity['storage_key'];
        $filePath = $directory.'/'.$directory;

        $this->reconcileUploadProviderState($strategy, $identity, $attributes, $disk, $filePath);
        $this->deleteAndVerifyDirectory($disk, $directory);
    }

    private function pendingUploadStrategy(array $attributes): string
    {
        $strategy = $attributes['upload_strategy'] ?? null;
        if (!is_string($strategy) || !in_array($strategy, ['local', 's3-simple', 's3-multipart', 'tus'], true)) {
            throw new RuntimeException('A pending upload has an unsupported strategy.');
        }

        return $strategy;
    }

    private function deleteTusStateIfNeeded(string $strategy, array $attributes): void
    {
        if ($strategy === 'tus') {
            $this->deleteTusTemporaryFile((string) ($attributes['tus_upload_key'] ?? ''));
        }
    }

    private function reconcileUploadProviderState(
        string $strategy,
        array $identity,
        array $attributes,
        FilesystemAdapter $disk,
        string $filePath,
    ): void {
        if ($strategy === 's3-multipart') {
            $this->abortPendingMultipartUpload($identity, $attributes, $disk, $filePath);
        } elseif ($strategy === 's3-simple') {
            abort_unless($identity['backend']->isS3(), 500, 'A direct S3 upload references a non-S3 backend.');
        }
    }

    private function abortPendingMultipartUpload(
        array $identity,
        array $attributes,
        FilesystemAdapter $disk,
        string $filePath,
    ): void {
        $uploadId = $attributes['multipart_upload_id'] ?? null;
        abort_unless(
            $identity['backend']->isS3()
            && is_string($uploadId)
            && $uploadId !== ''
            && $identity['backend']->bucket(),
            500,
            'Cannot reconcile the pending multipart upload.',
        );
        $this->abortAndVerifyMultipartUpload(
            $disk,
            (string) $identity['backend']->bucket(),
            $disk->path($filePath),
            $uploadId,
        );
    }

    private function deleteTusTemporaryFile(string $uploadKey): void
    {
        abort_unless(Str::isUuid($uploadKey), 500, 'Cannot reconcile a resumable upload without its upload key.');
        $path = storage_path('tus/'.$uploadKey);
        if (File::exists($path) && !File::delete($path)) {
            throw new RuntimeException('The abandoned resumable upload could not be removed.');
        }
        abort_if(File::exists($path), 500, 'The abandoned resumable upload could not be verified as removed.');

        $cache = new TusCache();
        if ($cache->get($uploadKey) !== null && !$cache->delete($uploadKey)) {
            throw new RuntimeException('The abandoned resumable upload cache could not be removed.');
        }
    }

    private function abortAndVerifyMultipartUpload(
        FilesystemAdapter $disk,
        string $bucket,
        string $key,
        string $uploadId,
    ): void {
        $client = $disk->getClient();
        $request = ['Bucket' => $bucket, 'Key' => $key, 'UploadId' => $uploadId];
        try {
            $client->abortMultipartUpload($request);
        } catch (Throwable $exception) {
            if (!$this->isNoSuchUpload($exception)) {
                throw $exception;
            }
        }

        try {
            $client->listParts($request);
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

    private function deleteAndVerifyDirectory($disk, string $directory): void
    {
        if ($disk->deleteDirectory($directory) === false) {
            throw new RuntimeException('File data could not be removed from storage.');
        }

        $filePath = $directory.'/'.$directory;
        abort_if(
            $disk->exists($filePath)
            || $disk->directoryExists($directory)
            || $disk->allFiles($directory) !== [],
            500,
            'File data could not be verified as removed from storage.',
        );
    }

    private function isSafeStorageKey(string $storageKey): bool
    {
        return $storageKey !== ''
            && strlen($storageKey) <= 1024
            && !str_contains($storageKey, '..')
            && !str_contains($storageKey, '/')
            && !str_contains($storageKey, '\\')
            && basename($storageKey) === $storageKey;
    }
}
