<?php

namespace App\Entitlements;

final readonly class PendingFileDeletionAttributes
{
    public function __construct(
        public ?PendingFileDeletionKind $kind,
        public PendingFileDeletionTarget $target,
        public PendingFileDeletionUpload $upload,
    ) {
    }

    public static function fromJson(string $json): self
    {
        $attributes = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($attributes)) {
            throw new \RuntimeException('A pending deletion has invalid file attributes.');
        }

        return new self(
            PendingFileDeletionKind::tryFrom(self::nullableString($attributes, 'kind') ?? ''),
            new PendingFileDeletionTarget(
                self::nullableString($attributes, 'upload_type'),
                self::nullableString($attributes, 'storage_key'),
            ),
            new PendingFileDeletionUpload(
                PendingUploadStrategy::tryFrom(self::nullableString($attributes, 'upload_strategy') ?? ''),
                self::nullableString($attributes, 'multipart_upload_id'),
                self::nullableString($attributes, 'tus_upload_key'),
            ),
        );
    }

    private static function nullableString(array $attributes, string $key): ?string
    {
        $value = $attributes[$key] ?? null;

        return is_string($value) ? $value : null;
    }
}
