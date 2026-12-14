<?php

namespace App\Console\Commands;

use App\Entitlements\CreatorPrivateStorage;
use Illuminate\Console\Command;

final class CleanCreatorPrivateStorageReservations extends Command
{
    protected $signature = 'creator-private-storage:clean-reservations';

    protected $description = 'Reconcile abandoned creator private storage uploads';

    public function handle(CreatorPrivateStorage $storage): int
    {
        $cleaned = $storage->cleanExpiredReservations();
        $this->info("Reconciled {$cleaned} abandoned private storage upload(s).");

        return self::SUCCESS;
    }
}
