<?php

namespace App\TelegramAccess\Commands;

use App\TelegramAccess\Membership\TelegramMembershipDrain;
use App\TelegramAccess\TelegramAccessRecovery;
use Illuminate\Console\Command;

final class DrainTelegramAccess extends Command
{
    protected $signature = 'telegram-access:drain';

    protected $description = 'Recover paid Telegram access grants and reconcile managed memberships';

    public function handle(TelegramAccessRecovery $recovery, TelegramMembershipDrain $membership): int
    {
        if (!config('telegram-access.recovery_enabled')) {
            return self::SUCCESS;
        }

        $recovery->recoverDeliveries();
        $recovery->flagInterruptedOperations();
        $recovery->pruneExpiredRecords();
        $membership->run();

        return self::SUCCESS;
    }
}
