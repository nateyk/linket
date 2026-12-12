<?php

namespace App\Entitlements;

final readonly class PrivateStorageFileData
{
    public function __construct(
        public string $uploadType,
        public int $fileSize,
        public string $storageKey,
    ) {
    }
}
