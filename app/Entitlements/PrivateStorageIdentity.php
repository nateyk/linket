<?php

namespace App\Entitlements;

final readonly class PrivateStorageIdentity
{
    public function __construct(
        public PrivateStorageLocation $location,
        public PrivateStoragePath $path,
    ) {
    }
}
