<?php

namespace App\Entitlements;

use DateTimeInterface;

final readonly class PrivateStorageReservationData
{
    public function __construct(
        public int $uploaderId,
        public ?int $workspaceId,
        public string $uploadType,
        public int $fileSize,
        public string $storageKey,
        public ?string $backendId,
        public string $strategy,
        public ?string $multipartUploadId = null,
        public ?DateTimeInterface $expiresAt = null,
        public ?string $tusUploadKey = null,
    ) {
    }
}
