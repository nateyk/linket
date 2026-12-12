<?php

namespace App\Entitlements;

final readonly class PendingFileDeletionPath
{
    public function __construct(
        public string $backendId,
        public string $fingerprint,
        public string $storageKeyHash,
        public string $storageKey,
    ) {
    }
}