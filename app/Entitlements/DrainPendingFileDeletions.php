<?php

namespace App\Entitlements;

use App\Models\User;
use Common\Files\FileEntry;
use Illuminate\Support\Facades\DB;
use LogicException;
use Throwable;

final class DrainPendingFileDeletions
{
    /**
     * Each item remains durable and charged to quota until deletion succeeds.
     * Filesystem operations must be idempotent across transaction retries.
     */
    public function run(int $limit = 100): int
    {
        if (DB::transactionLevel() !== 0) {
            throw new LogicException('Pending file deletions cannot be drained inside an existing transaction.');
        }

        $rows = DB::table('pending_file_deletions')->orderBy('updated_at')->orderBy('id')->limit($limit)->get();
        $cleaned = 0;

        foreach ($rows as $row) {
            try {
                $didClean = DB::transaction(function () use ($row): bool {
                    if ($row->creator_id !== null) {
                        User::query()->whereKey($row->creator_id)->lockForUpdate()->first();
                    }
                    $pending = DB::table('pending_file_deletions')
                        ->where('id', $row->id)
                        ->lockForUpdate()
                        ->first();
                    if ($pending === null) {
                        return false;
                    }

                    $attributes = json_decode($pending->file_attributes, true, 512, JSON_THROW_ON_ERROR);
                    $entry = (new FileEntry())->newFromBuilder($attributes);

                    // A storage path reused by a live entry must never be removed.
                    $live = FileEntry::query()->withTrashed()
                        ->where('backend_id', $entry->backend_id)
                        ->where('file_name', $entry->file_name)
                        ->exists();
                    if ($live) {
                        throw new LogicException('A pending deletion references a live file storage path.');
                    }

                    $disk = app(PendingDeletionBackend::class)->verifiedDisk($entry, $pending->backend_fingerprint);
                    $result = $entry->public
                        ? $disk->delete($entry->getStoragePath())
                        : $disk->deleteDirectory($entry->file_name);
                    if ($result === false || $disk->exists($entry->getStoragePath())) {
                        throw new LogicException('File data could not be removed from storage.');
                    }

                    DB::table('pending_file_deletions')->where('id', $pending->id)->delete();

                    return true;
                }, 3);
                $cleaned += (int) $didClean;
            } catch (Throwable $exception) {
                DB::table('pending_file_deletions')->where('id', $row->id)->update(['updated_at' => now()]);
                report($exception);
            }
        }

        return $cleaned;
    }
}
