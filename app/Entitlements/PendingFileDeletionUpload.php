<?php

namespace App\Entitlements;

final readonly class PendingFileDeletionUpload
{
    public function __construct(
        public ?string $strategy,
        public ?string $multipartUploadId,
        public ?string $tusUploadKey,
    ) {
    }
}