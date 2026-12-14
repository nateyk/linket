<?php

namespace App\Entitlements;

final readonly class PrivateStorageCommitData
{
    public function __construct(
        public int $uploaderId,
        public int $workspaceId,
        public string $uploadType,
        public int $fileSize,
    ) {
    }
}
