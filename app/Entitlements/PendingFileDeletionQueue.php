<?php

namespace App\Entitlements;

use Common\Files\FileEntry;
use Common\Files\Uploads\UploadLocationFingerprint;
use Common\Files\Uploads\Uploads;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

final class PendingFileDeletionQueue
{
    public function enqueueReservation(object $reservation): void
    {
        $backendId = (string) ($reservation->backend_id ?? '');
        $storageKey = (string) ($reservation->storage_key ?? '');
        $type = Uploads::type((string) ($reservation->upload_type ?? ''));
        $backend = $backendId !== '' ? Uploads::backend($backendId) : null;
        if ($backend === null || $type === null || $storageKey === '') {
            throw new InvalidArgumentException('An upload reservation has no resolvable storage identity.');
        }

        $fingerprint = (string) ($reservation->location_fingerprint ?? '');
        if ($fingerprint === '') {
            $fingerprint = app(UploadLocationFingerprint::class)->for($type, $backend);
        }
        $keyHash = (string) ($reservation->storage_key_hash ?? '');
        if ($keyHash === '') {
            $keyHash = hash('sha256', $storageKey);
        }

        $this->insert(
            (int) $reservation->creator_id,
            (int) $reservation->file_size,
            $backendId,
            $fingerprint,
            $keyHash,
            [
                'kind' => 'upload',
                'upload_type' => $type->name,
                'storage_key' => $storageKey,
                'upload_strategy' => (string) $reservation->upload_strategy,
                'multipart_upload_id' => $reservation->multipart_upload_id,
                'tus_upload_key' => $reservation->tus_upload_key ?? null,
            ],
        );
    }

    public function enqueueFileEntry(FileEntry $entry, int $privateBytes): void
    {
        if ($entry->public || !$entry->upload_type) {
            return;
        }

        $identity = $this->resolveFileEntryIdentity($entry);
        $creatorId = DB::table('workspaces')
            ->where('id', $entry->workspace_id)
            ->value('owner_id');

        $this->insert(
            $creatorId === null ? null : (int) $creatorId,
            max(0, $privateBytes),
            $identity['backend_id'],
            $identity['fingerprint'],
            hash('sha256', $identity['storage_key']),
            [
                'kind' => 'file',
                'upload_type' => $identity['upload_type'],
                'storage_key' => $identity['storage_key'],
            ],
        );
    }

    private function resolveFileEntryIdentity(FileEntry $entry): array
    {
        $backendId = (string) $entry->backend_id;
        $storageKey = (string) $entry->file_name;
        if ($backendId === '' || $storageKey === '') {
            throw new InvalidArgumentException('Private file deletion requires a backend and storage key.');
        }

        $uploadType = (string) $entry->upload_type;
        $type = Uploads::type($uploadType);
        $backend = Uploads::backend($backendId);
        if ($type === null || $backend === null) {
            throw new InvalidArgumentException('Private file deletion requires a resolvable upload type and backend.');
        }

        return [
            'backend_id' => $backendId,
            'fingerprint' => $entry->storage_fingerprint
                ?: app(UploadLocationFingerprint::class)->for($type, $backend),
            'storage_key' => $storageKey,
            'upload_type' => $uploadType,
        ];
    }

    private function insert(
        ?int $creatorId,
        int $privateBytes,
        string $backendId,
        string $fingerprint,
        string $storageKeyHash,
        array $attributes,
    ): void {
        if (DB::table('pending_file_deletions')
            ->where('location_fingerprint', $fingerprint)
            ->where('storage_key_hash', $storageKeyHash)
            ->exists()) {
            return;
        }

        DB::table('pending_file_deletions')->insert([
            'creator_id' => $creatorId,
            'private_bytes' => $privateBytes,
            'backend_id' => $backendId,
            'location_fingerprint' => $fingerprint,
            'storage_key_hash' => $storageKeyHash,
            'file_attributes' => json_encode($attributes, JSON_THROW_ON_ERROR),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
