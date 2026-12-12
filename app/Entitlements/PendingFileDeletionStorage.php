<?php

namespace App\Entitlements;

use Common\Files\Tus\TusCache;
use Common\Files\Uploads\Uploads;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

final class PendingFileDeletionStorage
{
    public function delete(PendingFileDeletionIdentity $identity, PendingFileDeletionAttributes $attributes): void
    {
        if ($attributes->kind === PendingFileDeletionKind::Upload) {
            $this->deleteAbandonedUpload($identity, $attributes);

            return;
        }
        if ($attributes->kind !== PendingFileDeletionKind::File) {
            throw new RuntimeException('A pending deletion has an unsupported record type.');
        }

        $disk = Uploads::disk($identity->type, $identity->backend);
        $this->deleteAndVerifyDirectory($disk, $identity->path);
    }

    private function deleteAbandonedUpload(PendingFileDeletionIdentity $identity, PendingFileDeletionAttributes $attributes): void
    {
        $strategy = $attributes->upload->requireStrategy();
        if ($strategy === PendingUploadStrategy::Tus) {
            $this->deleteTusTemporaryFile($attributes->upload);
        }

        $disk = Uploads::disk($identity->type, $identity->backend);

        if ($strategy === PendingUploadStrategy::S3Multipart) {
            $this->abortAndVerifyMultipartUpload($identity, $attributes->upload, $disk);
        } elseif ($strategy === PendingUploadStrategy::S3Simple) {
            abort_unless($identity->backend->isS3(), 500, 'A direct S3 upload references a non-S3 backend.');
        }

        $this->deleteAndVerifyDirectory($disk, $identity->path);
    }

    private function abortAndVerifyMultipartUpload(
        PendingFileDeletionIdentity $identity,
        PendingFileDeletionUpload $upload,
        FilesystemAdapter $disk,
    ): void {
        $request = $this->multipartUploadRequest($identity, $upload, $disk);
        $client = $disk->getClient();
        $this->abortMultipartUpload($client, $request);
        $this->assertMultipartUploadAborted($client, $request);
    }

    private function multipartUploadRequest(
        PendingFileDeletionIdentity $identity,
        PendingFileDeletionUpload $upload,
        FilesystemAdapter $disk,
    ): array {
        $uploadId = $upload->multipartUploadId;
        $bucket = $identity->backend->bucket();
        abort_unless($identity->backend->isS3(), 500, 'Cannot reconcile the pending multipart upload.');
        abort_unless(is_string($uploadId), 500, 'Cannot reconcile the pending multipart upload.');
        abort_unless($uploadId !== '', 500, 'Cannot reconcile the pending multipart upload.');
        abort_unless((bool) $bucket, 500, 'Cannot reconcile the pending multipart upload.');

        return [
            'Bucket' => $bucket,
            'Key' => $disk->path($identity->path->storageKey.'/'.$identity->path->storageKey),
            'UploadId' => $uploadId,
        ];
    }

    private function abortMultipartUpload(object $client, array $request): void
    {
        try {
            $client->abortMultipartUpload($request);
        } catch (Throwable $exception) {
            $this->rethrowUnlessUploadIsMissing($exception);
        }
    }

    private function assertMultipartUploadAborted(object $client, array $request): void
    {
        try {
            $client->listParts($request);
        } catch (Throwable $exception) {
            if ($this->isNoSuchUpload($exception)) {
                return;
            }
            throw $exception;
        }

        throw new RuntimeException('The abandoned multipart upload is still present in storage.');
    }

    private function rethrowUnlessUploadIsMissing(Throwable $exception): void
    {
        if ($this->isNoSuchUpload($exception)) {
            return;
        }

        throw $exception;
    }

    private function deleteTusTemporaryFile(PendingFileDeletionUpload $upload): void
    {
        $uploadKey = $upload->tusUploadKey;
        abort_unless(
            is_string($uploadKey) && Str::isUuid($uploadKey),
            500,
            'Cannot reconcile a resumable upload without its upload key.',
        );
        $path = storage_path('tus/'.$uploadKey);
        if (File::exists($path) && !File::delete($path)) {
            throw new RuntimeException('The abandoned resumable upload could not be removed.');
        }
        abort_if(File::exists($path), 500, 'The abandoned resumable upload could not be verified as removed.');

        $cache = new TusCache();
        if ($cache->get($uploadKey) !== null && !$cache->delete($uploadKey)) {
            throw new RuntimeException('The abandoned resumable upload cache could not be removed.');
        }
    }

    private function isNoSuchUpload(Throwable $exception): bool
    {
        return method_exists($exception, 'getAwsErrorCode')
            && $exception->getAwsErrorCode() === 'NoSuchUpload';
    }

    private function deleteAndVerifyDirectory(FilesystemAdapter $disk, PendingFileDeletionPath $path): void
    {
        $directory = $path->storageKey;
        if ($disk->deleteDirectory($directory) === false) {
            throw new RuntimeException('File data could not be removed from storage.');
        }

        $filePath = $directory.'/'.$directory;
        abort_if(
            $disk->exists($filePath)
            || $disk->directoryExists($directory)
            || $disk->allFiles($directory) !== [],
            500,
            'File data could not be verified as removed from storage.',
        );
    }
}
