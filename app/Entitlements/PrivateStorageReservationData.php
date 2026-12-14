<?php

namespace App\Entitlements;

final readonly class PrivateStorageReservationData
{
    public int $uploaderId;

    public ?int $workspaceId;

    public string $uploadType;

    public int $fileSize;

    public string $storageKey;

    public ?string $backendId;

    public string $strategy;

    public ?string $multipartUploadId;

    public ?\DateTimeInterface $expiresAt;

    public ?string $tusUploadKey;

    public function __construct(
        PrivateStorageReservationOwner $owner,
        PrivateStorageFileData $file,
        PrivateStorageUploadData $upload,
    ) {
        $this->uploaderId = $owner->uploaderId;
        $this->workspaceId = $owner->workspaceId;
        $this->uploadType = $file->uploadType;
        $this->fileSize = $file->fileSize;
        $this->storageKey = $file->storageKey;
        $this->backendId = $upload->backendId;
        $this->strategy = $upload->strategy;
        $this->multipartUploadId = $upload->multipartUploadId;
        $this->expiresAt = $upload->expiresAt;
        $this->tusUploadKey = $upload->tusUploadKey;
    }
}
