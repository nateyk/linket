<?php

namespace Common\Files\Tus;

use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use RuntimeException;

class DeleteExpiredTusUploads extends Command
{
    protected $signature = 'tus:abort_expired';

    protected $description = 'Abort and delete expired TUS uploads.';

    public function handle(): int
    {
        $cache = app(TusCache::class);
        $directory = storage_path('tus');

        if (File::exists($directory)) {
            foreach (File::allFiles($directory) as $file) {
                $uploadKey = $file->getFilename();
                if (!Str::isUuid($uploadKey)) {
                    continue;
                }

                app(TusUploadLock::class)->run(
                    $uploadKey,
                    function () use ($cache, $uploadKey, $file): bool {
                        $tusData = $cache->get($uploadKey);
                        $expiresAt = Arr::get($tusData, 'expires_at');
                        if ($expiresAt && Carbon::parse($expiresAt)->gte(Carbon::now())) {
                            return false;
                        }

                        if ($tusData !== null && !$cache->delete($uploadKey)) {
                            throw new RuntimeException('Expired TUS metadata could not be removed.');
                        }
                        if (File::exists($file->getPathname()) && !File::delete($file->getPathname())) {
                            throw new RuntimeException('Expired TUS data could not be removed.');
                        }

                        return true;
                    },
                    wait: false,
                );
            }
        }

        $this->info('Expired TUS uploads deleted.');

        return Command::SUCCESS;
    }
}
