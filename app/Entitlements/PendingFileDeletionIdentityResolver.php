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
        $type = $this->resolveUploadType($attributes->target->requireUploadType());
        $path = $this->resolvePath($pending, $attributes->target->requireStorageKey());
        $backend = $this->resolveUploadBackend($path->backendId);
        $identity = new PendingFileDeletionIdentity($path, $type, $backend);
        $this->assertCurrentLocation($identity);

        return $identity;
    }

    private function resolvePath(object $pending, string $storageKey): PendingFileDeletionPath
    {
        $path = new PendingFileDeletionPath(
            $this->requiredIdentityField($pending->backend_id ?? null),
            $this->requiredIdentityField($pending->location_fingerprint ?? null),
            hash('sha256', $storageKey),
            $storageKey,
        );
        $this->assertStorageKeyHashMatches($pending, $path);

        return $path;
    }

    private function requiredIdentityField(mixed $value): string
    {
        if (!is_string($value)) {
            throw new RuntimeException('A pending deletion has incomplete storage identity data.');
        }
        if ($value === '') {
            throw new RuntimeException('A pending deletion has incomplete storage identity data.');
        }

        return $value;
    }

    private function assertStorageKeyHashMatches(object $pending, PendingFileDeletionPath $path): void
    {
        if (!hash_equals((string) ($pending->storage_key_hash ?? ''), $path->storageKeyHash)) {
            throw new RuntimeException('A pending deletion has incomplete storage identity data.');
        }
    }

    private function resolveUploadType(string $typeName): UploadType
    {
        $type = Uploads::type($typeName);
        if (!$type instanceof UploadType) {
            throw new RuntimeException('The pending deletion storage backend is unavailable.');
        }

        return $type;
    }

    private function resolveUploadBackend(string $backendId): UploadBackend
    {
        $backend = Uploads::backend($backendId);
        if (!$backend instanceof UploadBackend) {
            throw new RuntimeException('The pending deletion storage backend is unavailable.');
        }

        return $backend;
    }

    private function assertCurrentLocation(PendingFileDeletionIdentity $identity): void
    {
        $fingerprint = app(UploadLocationFingerprint::class)->for($identity->type, $identity->backend);
        if (!hash_equals($identity->path->fingerprint, $fingerprint)) {
            throw new RuntimeException('The configured storage location changed; pending deletion is retained.');
        }
    }
}
