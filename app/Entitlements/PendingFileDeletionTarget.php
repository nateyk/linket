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
        $storageKey = $this->storageKey ?? $this->invalidStorageKey();
        $this->assertStorageKeyLength($storageKey);
        $this->assertNoTraversal($storageKey);
        $this->assertFlatStorageKey($storageKey);

        return $storageKey;
    }

    private function assertStorageKeyLength(string $storageKey): void
    {
        if ($storageKey === '') {
            $this->invalidStorageKey();
        }
        if (strlen($storageKey) > 1024) {
            $this->invalidStorageKey();
        }
    }

    private function assertNoTraversal(string $storageKey): void
    {
        if (str_contains($storageKey, '..')) {
            $this->invalidStorageKey();
        }
    }

    private function assertFlatStorageKey(string $storageKey): void
    {
        if (str_contains($storageKey, '/')) {
            $this->invalidStorageKey();
        }
        if (str_contains($storageKey, '\\')) {
            $this->invalidStorageKey();
        }
        if (basename($storageKey) !== $storageKey) {
            $this->invalidStorageKey();
        }
    }

    private function invalidStorageKey(): never
    {
        throw new RuntimeException('A pending deletion has an invalid upload type or storage key.');
    }
}
