<?php

namespace App\Entitlements;

use Common\Files\Uploads\UploadBackend;
use Common\Files\Uploads\UploadType;

final readonly class PrivateStorageLocation
{
    public function __construct(
        public UploadType $type,
        public UploadBackend $backend,
        public string $fingerprint,
    ) {
    }
}
