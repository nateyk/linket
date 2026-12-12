<?php

namespace Common\Files\Actions\Deletion;

use Common\Files\Events\FileEntriesDeleted;
use Common\Files\FileEntry;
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
            $deletedIds = DB::transaction(function () use ($chunk): array {
                $storage = app(\App\Entitlements\CreatorPrivateStorage::class);
                $storage->lockForDeletion($chunk->pluck('id')->all());

                // Re-read after the creator locks: another deletion may have
                // already removed an entry selected by the caller.
                $current = FileEntry::query()->withTrashed()
                    ->whereIn('id', $chunk->pluck('id'))
                    ->lockForUpdate()
                    ->get();

                $storage->queueFileDeletions($current);
                $this->deleteEntries($current);

                return $current->pluck('id')->all();
            }, 3);
            if ($deletedIds !== []) {
                event(new FileEntriesDeleted($deletedIds, true));
            }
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

}
