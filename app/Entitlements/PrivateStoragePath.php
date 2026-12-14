<?php

namespace App\Entitlements;

final readonly class PrivateStoragePath
{
    public function __construct(
        public string $storageKey,
        public string $storageKeyHash,
    ) {
    }
}
