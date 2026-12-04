<?php

namespace App\Telegram\Commands;

use App\Telegram\Services\TelegramDeliveryWorker;
use Illuminate\Console\Command;

final class DrainTelegramDeliveries extends Command
{
    protected $signature = 'telegram:drain-deliveries';

    protected $description = 'Deliver due Telegram notifications and retry transient failures';

    public function handle(TelegramDeliveryWorker $worker): int
    {
        return $worker->drain() === 0 ? self::SUCCESS : self::FAILURE;
    }
}
