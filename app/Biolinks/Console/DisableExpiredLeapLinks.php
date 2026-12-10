<?php

namespace App\Biolinks\Console;

use App\Stores\Models\Store;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

class DisableExpiredLeapLinks extends Command
{
    protected $signature = 'leapLinks:disable';

    public function handle(): int
    {
        $disabled = DB::table(Store::pivotTable())
            ->where('leap_until', '<', Carbon::now())
            ->update(['leap_until' => null]);

        $this->info("Disabled {$disabled} expired leap links.");

        return 0;
    }
}
