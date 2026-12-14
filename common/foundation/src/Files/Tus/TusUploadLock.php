<?php

namespace Common\Files\Tus;

use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

final class TusUploadLock
{
    /**
     * Serialize operations on one upload across PHP workers sharing local storage.
     *
     * Fixed lock stripes are never removed, so a new process cannot lock a
     * different inode while another process still holds the original lock.
     */
    public function run(string $uploadKey, callable $callback, bool $wait = true): mixed
    {
        abort_unless(Str::isUuid($uploadKey), 400, 'Invalid upload key.');

        $directory = storage_path('tus-locks');
        File::ensureDirectoryExists($directory, 0700);
        $stripe = substr(hash('sha256', $uploadKey), 0, 2);
        $handle = fopen($directory.'/'.$stripe.'.lock', 'c');

        if ($handle === false) {
            throw new RuntimeException('Could not open the upload lock.');
        }

        $acquired = false;
        try {
            $acquired = flock($handle, LOCK_EX | ($wait ? 0 : LOCK_NB));
            if (!$acquired) {
                if ($wait) {
                    throw new RuntimeException('Could not acquire the upload lock.');
                }

                return false;
            }

            return $callback();
        } finally {
            if ($acquired) {
                flock($handle, LOCK_UN);
            }
            fclose($handle);
        }
    }
}
