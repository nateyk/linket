<?php

namespace App\Entitlements;

use Common\Files\Uploads\UploadBackend;
use Common\Files\Uploads\UploadType;

final readonly class PendingFileDeletionIdentity
{
    public function __construct(
        public PendingFileDeletionPath $path,
        public UploadType $type,
        public UploadBackend $backend,
    ) {
    }
}