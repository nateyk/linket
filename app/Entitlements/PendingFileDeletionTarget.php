<?php

namespace App\Entitlements;

use RuntimeException;

final readonly class PendingFileDeletionTarget
{
    public function __construct(
        public ?string $uploadType,
        public ?string $storageKey,
    ) {
    }

    public function requireUploadType(): string
    {
        return $this->uploadType ?? throw new RuntimeException(
            'A pending deletion has an invalid upload type or storage key.',
        );
    }

    public function requireStorageKey(): string
    {
        $storageKey = $this->storageKey;
        if ($storageKey === null) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }

        if ($storageKey === '') {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }
        if (strlen($storageKey) > 1024) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }
        if (str_contains($storageKey, '..')) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }
        if (str_contains($storageKey, '/')) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }
        if (str_contains($storageKey, '\\')) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }
        if (basename($storageKey) !== $storageKey) {
            throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
        }

        return $storageKey;
    }
}
