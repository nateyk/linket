<?php

namespace App\Console\Commands;

use App\Entitlements\DrainPendingFileDeletions;
use Illuminate\Console\Command;

final class CleanPendingFileDeletions extends Command
{
    protected $signature = 'files:clean-pending-deletions';
    protected $description = 'Retry committed file deletions and release accounted storage';

    public function handle(DrainPendingFileDeletions $deletions): int
    {
        $cleaned = $deletions->run();
        $this->info("Completed {$cleaned} pending file deletion(s).");

        return self::SUCCESS;
    }
}
