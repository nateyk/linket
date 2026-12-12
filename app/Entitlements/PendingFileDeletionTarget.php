<?php

namespace App\Entitlements;

final readonly class PendingFileDeletionTarget
{
    public function __construct(
        public ?string $uploadType,
        public ?string $storageKey,
    ) {
    }
}