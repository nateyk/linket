<?php

namespace Common\Files\S3;

use Common\Files\Actions\CreateFileEntry;
use Common\Files\Events\FileUploaded;
use Common\Files\FileEntry;
use Common\Files\FileEntryPayload;
use Common\Files\Uploads\UploadGrant;
use Common\Files\Uploads\Uploads;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Support\Facades\Gate;

/**
 * @tags Files
 */
class S3FileEntryController extends Controller
{
    public function store(Request $request)
    {
        $validatedData = $request->validate([
            'clientExtension' => 'required|string',
            'clientMime' => 'nullable|string|max:255',
            'clientName' => 'required|string',
            'clientSize' => 'required|int',
            'uploadGrant' => 'required|string',
            'uploadStrategy' => 'nullable|in:multipart',
            'parentId' => 'nullable|exists:file_entries,id',
            'relativePath' => 'nullable|string',
            'workspaceId' => 'nullable|int',
            'uploadType' => 'required|string',
            'backendId' => 'required|string',
        ]);

        $resolved = app(UploadGrant::class)->resolve($request, $validatedData['uploadGrant'], ($validatedData['uploadStrategy'] ?? null) === 'multipart' ? 'multipart' : 'simple', true);
        $payload = $resolved['payload'];
        $validatedData = $resolved['grant']['metadata'];

        $reservationId = $resolved['grant']['privateStorageReservationId'] ?? null;
        $storage = app(\App\Entitlements\CreatorPrivateStorage::class);
        $disk = Uploads::disk($payload->uploadType, $payload->backend);
        $objectPath = trim(($payload->diskPrefix ?? '').'/'.$payload->filename, '/');
        $committed = false;

        try {
            $actualFileSize = $disk->size($objectPath);
            abort_unless(
                $actualFileSize === $payload->size,
                422,
                __('The uploaded file size does not match its reservation.'),
            );
            $payload->size = $actualFileSize;

            $fileEntry = $storage->commit(
                $reservationId,
                new \App\Entitlements\PrivateStorageCommitData(
                    uploaderId: (int) $request->user()->id,
                    workspaceId: (int) $payload->workspaceId,
                    uploadType: $payload->uploadType->name,
                    fileSize: $payload->size,
                ),
                function () use ($payload, $validatedData): FileEntry {
                    $fileEntry = (new CreateFileEntry())->execute($payload);
                    $fileEntry = $payload->uploadType->runHandler($fileEntry, $validatedData);
                    event(new FileUploaded($fileEntry));

                    return $fileEntry;
                },
            );
            $committed = true;
        } finally {
            if (!$committed) {
                $fileEntryExists = FileEntry::query()
                    ->where('file_name', $payload->filename)
                    ->exists();
                if (!$fileEntryExists) {
                    $disk->delete($objectPath);
                    abort_if(
                        $disk->exists($objectPath),
                        500,
                        __('The failed upload could not be removed from storage.'),
                    );
                }
                $storage->release($reservationId);
            }
        }

        return response()->json(['fileEntry' => $fileEntry]);
    }
}
