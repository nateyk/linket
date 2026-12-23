<?php

namespace App\Console\Commands;

use App\Analytics\CreatorConversionDelivery;
use Illuminate\Console\Command;

final class DrainCreatorConversionEvents extends Command
{
    protected $signature = 'analytics:drain-creator-conversions';

    protected $description = 'Deliver consented creator conversion events';

    public function handle(CreatorConversionDelivery $delivery): int
    {
        $delivery->drain();

        return self::SUCCESS;
    }
}
