<?php

namespace App\Entitlements;

final readonly class PendingFileDeletionAttributes
{
    public function __construct(
        public ?string $kind,
        public PendingFileDeletionTarget $target,
        public PendingFileDeletionUpload $upload,
    ) {
    }
}