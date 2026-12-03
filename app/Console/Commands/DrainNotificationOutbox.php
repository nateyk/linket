<?php

namespace App\Console\Commands;

use App\Notifications\NotificationOutbox;
use Illuminate\Console\Command;

class DrainNotificationOutbox extends Command
{
    protected $signature = 'notifications:drain-outbox';

    protected $description = 'Deliver pending notification events to the inbox';

    public function handle(NotificationOutbox $outbox): int
    {
        return $outbox->drain() === 0 ? self::SUCCESS : self::FAILURE;
    }
}
