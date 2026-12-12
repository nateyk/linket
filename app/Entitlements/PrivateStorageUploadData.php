<?php

namespace App\Entitlements;

use DateTimeInterface;

final readonly class PrivateStorageUploadData
{
    public function __construct(
        public ?string $backendId,
        public string $strategy,
        public ?string $multipartUploadId = null,
        public ?DateTimeInterface $expiresAt = null,
        public ?string $tusUploadKey = null,
    ) {
    }
}
