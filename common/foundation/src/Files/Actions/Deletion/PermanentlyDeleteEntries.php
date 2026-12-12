<?php

namespace Common\Files\Actions\Deletion;

use Common\Files\Events\FileEntriesDeleted;
use Common\Files\FileEntry;
use Common\Files\Uploads\Uploads;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class PermanentlyDeleteEntries extends SoftDeleteEntries
{
    /**
     * Permanently delete file entries, related records and files from disk.
     */
    protected function delete(Collection|array $entries): void
    {
        $this->chunkChildEntries($entries, function ($chunk) {
            DB::transaction(function () use ($chunk): void {
                app(\App\Entitlements\CreatorPrivateStorage::class)
                    ->lockForDeletion($chunk->pluck('id')->all());
                app(\App\Entitlements\CreatorPrivateStorage::class)->queueFileDeletions($chunk);
                $this->deleteEntries($chunk);
                $this->deleteFiles($chunk);
            }, 3);
            event(new FileEntriesDeleted($chunk->pluck('id')->toArray(), true));
        });
    }

    /**
     * Delete file entries from database.
     */
    private function deleteEntries(Collection $entries): void
    {
        $entryIds = $entries->pluck('id');

        // detach users
        DB::table('file_entry_models')
            ->whereIn('file_entry_id', $entryIds)
            ->delete();

        // detach tags
        DB::table('taggables')
            ->where('taggable_type', FileEntry::MODEL_TYPE)
            ->whereIn('taggable_id', $entryIds)
            ->delete();

        FileEntry::query()
            ->whereIn('id', $entries->pluck('id'))
            ->forceDelete();
    }

    /**
     * Delete files from disk.
     */
    private function deleteFiles(Collection $entries): void
    {
        $entries
            ->filter(function (FileEntry $entry) {
                return $entry->type !== 'folder';
            })
            ->each(function (FileEntry $entry) {
                if (!$entry->public && $entry->upload_type && $entry->backend_id && Uploads::type($entry->upload_type) !== null) {
                    return;
                $disk = $entry->getDisk();
                }
                if ($entry->public) {
                    $disk->delete($entry->getStoragePath());
                } else {
                    $disk->deleteDirectory($entry->file_name);
                }
                abort_if(
                    $disk->exists($entry->getStoragePath()),
                    500,
                    'File data could not be removed from storage.',
                );
            });
    }
}
