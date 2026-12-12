<?php

namespace App\Entitlements;

final readonly class PendingFileDeletionUpload
{
    public function __construct(
        public ?PendingUploadStrategy $strategy,
        public ?string $multipartUploadId,
        public ?string $tusUploadKey,
    ) {
    }

    public function requireStrategy(): PendingUploadStrategy
    {
        return $this->strategy ?? throw new \RuntimeException('A pending upload has an unsupported strategy.');
    }
}
