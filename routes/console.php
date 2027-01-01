<?php

use App\Webhooks\Console\DeleteOldWebhookDeliveries;
use App\Biolinks\Console\DisableExpiredLeapLinks;
use App\Links\Console\ArchiveExpiredLinkeables;
use App\Demo\Console\ResetDemoSite;
use App\Console\Commands\DrainNotificationOutbox;
use App\Console\Commands\MonitorAdminNotificationIncidents;
use App\Console\QueueRuntimePolicy;
use Illuminate\Support\Facades\Schedule;
use App\Storefront\Commands\ReconcileMarketplaceFinancesCommand;

Schedule::command(ArchiveExpiredLinkeables::class)
->everyFifteenMinutes();

Schedule::command(DisableExpiredLeapLinks::class)
->everyFifteenMinutes();

Schedule::command(DeleteOldWebhookDeliveries::class)->dailyAt('03:30');

if (config('app.demo')) {
  Schedule::command(ResetDemoSite::class)->daily();
}

if (QueueRuntimePolicy::usesHorizon((string) config('queue.default'))) {
  Schedule::command('horizon:snapshot')->everyFiveMinutes();
}

Schedule::command(ReconcileMarketplaceFinancesCommand::class)->everyTenMinutes()->withoutOverlapping()->onOneServer();

Schedule::command(DrainNotificationOutbox::class)->everyMinute();
Schedule::command(\App\Telegram\Commands\DrainTelegramDeliveries::class)->everyMinute()->withoutOverlapping()->onOneServer();
Schedule::command(MonitorAdminNotificationIncidents::class)->everyFiveMinutes()->withoutOverlapping()->onOneServer();
Schedule::command(\App\Console\Commands\CleanCreatorPrivateStorageReservations::class)
    ->everyFifteenMinutes()->withoutOverlapping()->onOneServer();


Schedule::command(\App\Telegram\Commands\PruneTelegramRecords::class)
    ->dailyAt('04:00')->withoutOverlapping()->onOneServer();

// Refresh public discovery files using the existing cPanel scheduler.
Schedule::command('sitemap:generate')->dailyAt('02:30')->withoutOverlapping(125);

Schedule::command(\App\Console\Commands\CleanPendingFileDeletions::class)
    ->everyFiveMinutes()->withoutOverlapping();

Schedule::command(\App\Console\Commands\DrainCreatorConversionEvents::class)
    ->everyMinute()->withoutOverlapping()->onOneServer();

Schedule::command(\App\TelegramAccess\Commands\DrainTelegramAccess::class)
    ->everyMinute()->withoutOverlapping(2)->onOneServer();
