<?php

namespace Common\Files\Tus;

use Common\Files\Actions\CreateFileEntry;
use Common\Files\Actions\FileUploadValidator;
use Common\Files\Actions\StoreFile;
use Common\Files\Events\FileUploaded;
use Common\Files\FileEntry;
use Common\Files\FileEntryPayload;
use Common\Files\Uploads\SecureUpload;
use Common\Files\Uploads\Uploads;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Gate;

/**
 * @tags Files
 */
class TusFileEntryController extends Controller
{
    /**
     * Store tus file entry
     *
     * @operationId storeTusFileEntry
     */
    public function store(Request $request)
    {
        $data = $request->validate([
            'uploadKey' => 'required|string',
        ]);

        return app(TusUploadLock::class)->run($data['uploadKey'], function () use ($request, $data) {

        $tusData = (new TusCache())->get($data['uploadKey']);
        if (!$tusData) {
            return abort(404);
        }
        abort_unless($request->user() && (int) ($tusData['user_id'] ?? 0) === (int) $request->user()->id, 403);

        $uploadType = $tusData['metadata']['uploadType'] ?? null;
        $metadata = $tusData['metadata'];
        $tusFilePath = $tusData['file_path'];
        $metadata['size'] = $tusData['size'];
        // tus temp file fingerprint, not needed anymore
        unset($metadata['name']);

        $payload = new FileEntryPayload($metadata);

        app(SecureUpload::class)->assertAuthorized($request, $payload);
        abort_unless(is_file($tusFilePath) && filesize($tusFilePath) === (int) $tusData['size'] && (int) ($tusData['offset'] ?? -1) === (int) $tusData['size'], 422, 'Upload is incomplete.');

        if (
            $payload->uploadType->name === 'digitalProductFiles' &&
            $payload->workspaceId
        ) {
            $detectedMime = File::mimeType($tusFilePath)
                ?: 'application/octet-stream';
            $errors = FileUploadValidator::validateForUploadType(
                $payload->uploadType,
                $payload->size,
                $payload->clientExtension,
                $detectedMime,
            );
            abort_if($errors, 422, $errors?->first());

            $sampleError = \App\Storefront\ProductSamplePolicy::uploadError(
                $payload->uploadType->name,
                $payload->clientExtension,
                $detectedMime,
                (int) $payload->size,
            );
            abort_if($sampleError !== null, 422, $sampleError);

            $payload->clientMime = $detectedMime;
            app(\App\Storefront\ProductSettings::class)
                ->enforceFileSizePolicy($payload->size);
        }

        $storage = app(\App\Entitlements\CreatorPrivateStorage::class);
        $reservationId = $tusData['private_storage_reservation_id'] ?? null;
        $committed = false;

        try {
            $storedPath = (new StoreFile())->execute($payload, [
                'path' => $tusFilePath,
                'moveFile' => true,
            ]);
            abort_unless($storedPath !== false, 500, __('The uploaded file could not be stored.'));

            $fileEntry = $storage->commit(
                $reservationId,
                new \App\Entitlements\PrivateStorageCommitData(
                    uploaderId: (int) $request->user()->id,
                    workspaceId: (int) $payload->workspaceId,
                    uploadType: $payload->uploadType->name,
                    fileSize: $payload->size,
                ),
                function () use ($payload, $metadata): FileEntry {
                    $fileEntry = (new CreateFileEntry())->execute($payload);
                    $fileEntry = $payload->uploadType->runHandler($fileEntry, $metadata);
                    event(new FileUploaded($fileEntry));

                    return $fileEntry;
                },
            );
            $committed = true;
        } finally {
            if (!$committed) {
                $disk = Uploads::disk($payload->uploadType, $payload->backend);
                $disk->deleteDirectory($payload->filename);
                abort_if(
                    $disk->exists($payload->filename.'/'.$payload->filename),
                    500,
                    __('The failed upload could not be removed from storage.'),
                );
                if (is_file($tusFilePath) && !File::delete($tusFilePath)) {
                    abort(500, __('The incomplete upload could not be removed.'));
                }
                $storage->release($reservationId);
                (new TusCache())->delete($data['uploadKey']);
            }
        }

        File::delete($tusFilePath);
        (new TusCache())->delete($data['uploadKey']);

        return response()->json(['fileEntry' => $fileEntry]);
        });
    }
}
