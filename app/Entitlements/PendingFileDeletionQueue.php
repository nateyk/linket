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
        $identity = $this->resolveReservationIdentity($reservation);
        $fingerprint = $this->reservationFingerprint($reservation, $identity);
        $keyHash = $this->reservationKeyHash($reservation, $identity['storage_key']);

        $this->insert(
            (int) $reservation->creator_id,
            (int) $reservation->file_size,
            [
                'backend_id' => $identity['backend_id'],
                'fingerprint' => $fingerprint,
                'storage_key_hash' => $keyHash,
            ],
            [
                'kind' => 'upload',
                'upload_type' => $identity['type']->name,
                'storage_key' => $identity['storage_key'],
                'upload_strategy' => (string) $reservation->upload_strategy,
                'multipart_upload_id' => $reservation->multipart_upload_id,
                'tus_upload_key' => $reservation->tus_upload_key ?? null,
            ],
        );
    }

    private function resolveReservationIdentity(object $reservation): array
    {
        return [
            'backend_id' => $this->requiredReservationBackendId($reservation),
            'storage_key' => $this->requiredReservationStorageKey($reservation),
            'type' => $this->requiredReservationType($reservation),
            'backend' => $this->requiredReservationBackend($reservation),
        ];
    }

    private function requiredReservationBackendId(object $reservation): string
    {
        $backendId = (string) ($reservation->backend_id ?? '');
        if ($backendId === '') {
            throw new InvalidArgumentException('An upload reservation has no resolvable storage identity.');
        }

        return $backendId;
    }

    private function requiredReservationStorageKey(object $reservation): string
    {
        $storageKey = (string) ($reservation->storage_key ?? '');
        if ($storageKey === '') {
            throw new InvalidArgumentException('An upload reservation has no resolvable storage identity.');
        }

        return $storageKey;
    }

    private function requiredReservationType(object $reservation): \Common\Files\Uploads\UploadType
    {
        $type = Uploads::type((string) ($reservation->upload_type ?? ''));
        if ($type === null) {
            throw new InvalidArgumentException('An upload reservation has no resolvable storage identity.');
        }

        return $type;
    }

    private function requiredReservationBackend(object $reservation): \Common\Files\Uploads\UploadBackend
    {
        $backendId = $this->requiredReservationBackendId($reservation);
        $backend = Uploads::backend($backendId);
        if ($backend === null) {
            throw new InvalidArgumentException('An upload reservation has no resolvable storage identity.');
        }

        return $backend;
    }

    private function reservationFingerprint(object $reservation, array $identity): string
    {
        $fingerprint = (string) ($reservation->location_fingerprint ?? '');

        return $fingerprint !== ''
            ? $fingerprint
            : app(UploadLocationFingerprint::class)->for($identity['type'], $identity['backend']);
    }

    private function reservationKeyHash(object $reservation, string $storageKey): string
    {
        $keyHash = (string) ($reservation->storage_key_hash ?? '');

        return $keyHash !== '' ? $keyHash : hash('sha256', $storageKey);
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
            [
                'backend_id' => $identity['backend_id'],
                'fingerprint' => $identity['fingerprint'],
                'storage_key_hash' => hash('sha256', $identity['storage_key']),
            ],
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
        array $identity,
        array $attributes,
    ): void {
        if (DB::table('pending_file_deletions')
            ->where('location_fingerprint', $identity['fingerprint'])
            ->where('storage_key_hash', $identity['storage_key_hash'])
            ->exists()) {
            return;
        }

        DB::table('pending_file_deletions')->insert([
            'creator_id' => $creatorId,
            'private_bytes' => $privateBytes,
            'backend_id' => $identity['backend_id'],
            'location_fingerprint' => $identity['fingerprint'],
            'storage_key_hash' => $identity['storage_key_hash'],
            'file_attributes' => json_encode($attributes, JSON_THROW_ON_ERROR),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }
}
