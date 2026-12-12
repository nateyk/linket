<?php

namespace App\Entitlements;

use Common\Files\Uploads\UploadBackend;
use Common\Files\Uploads\UploadLocationFingerprint;
use Common\Files\Uploads\UploadType;
use Common\Files\Uploads\Uploads;
use RuntimeException;

final class PendingFileDeletionIdentityResolver
{
    public function resolve(object $pending, PendingFileDeletionAttributes $attributes): PendingFileDeletionIdentity
    {
        $target = $attributes->target;
        if ($target->uploadType === null || $target->storageKey === null || !$this->isSafeStorageKey($target->storageKey)) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }

        $backendId = (string) ($pending->backend_id ?? '');
        $fingerprint = (string) ($pending->location_fingerprint ?? '');
        $storageKeyHash = hash('sha256', $target->storageKey);
        if (
            $backendId === ''
            || $fingerprint === ''
            || !hash_equals((string) $pending->storage_key_hash, $storageKeyHash)
        ) {
            throw new RuntimeException('A pending deletion has incomplete storage identity data.');
        }

        $type = Uploads::type($target->uploadType);
        $backend = Uploads::backend($backendId);
        if (!$type instanceof UploadType || !$backend instanceof UploadBackend) {
            throw new RuntimeException('The pending deletion storage backend is unavailable.');
        }

        $identity = new PendingFileDeletionIdentity(
            new PendingFileDeletionPath($backendId, $fingerprint, $storageKeyHash, $target->storageKey),
            $type,
            $backend,
        );
        $currentFingerprint = app(UploadLocationFingerprint::class)->for($type, $backend);
        if (!hash_equals($fingerprint, $currentFingerprint)) {
            throw new RuntimeException('The configured storage location changed; pending deletion is retained.');
        }

        return $identity;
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
