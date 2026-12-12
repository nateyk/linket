<?php

namespace App\Entitlements;

use Common\Files\FileEntry;
use Common\Files\Uploads\UploadDiskLocation;
use Common\Files\Uploads\Uploads;
use Illuminate\Contracts\Filesystem\Filesystem;
use LogicException;

final class PendingDeletionBackend
{
    /**
     * Bind a pending deletion to the current backend and resolved location without
     * persisting credentials. Unknown or legacy locations remain queued.
     *
     * @return array{fingerprint: string, disk: Filesystem}|null
     */
    public function resolve(FileEntry $entry): ?array
    {
        if (!$entry->upload_type || !$entry->backend_id) {
            return null;
        }

        $type = Uploads::type($entry->upload_type);
        $backend = Uploads::backend($entry->backend_id);
        $key = config('app.key');
        if (!$type || !$backend || !is_string($key) || $key === '') {
            return null;
        }

        $location = new UploadDiskLocation($type, $backend);
        $identity = json_encode([$type, $backend, $location], JSON_THROW_ON_ERROR);
        $fingerprint = hash_hmac('sha256', $identity, $key);

        return [
            'fingerprint' => $fingerprint,
            'disk' => Uploads::disk($type, $backend),
        ];
    }

    public function verifiedDisk(FileEntry $entry, ?string $expected): Filesystem
    {
        $resolved = $this->resolve($entry);
        if (!$resolved || !$expected || !hash_equals($expected, $resolved['fingerprint'])) {
            throw new LogicException('Pending deletion backend configuration changed or could not be verified.');
        }

        return $resolved['disk'];
    }
}
