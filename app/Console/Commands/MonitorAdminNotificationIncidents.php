<?php

namespace App\Console\Commands;

use App\Notifications\AdminOperationalIncident;
use App\Notifications\AdminOperationalSignal;
use App\Payments\Models\ChapaWebhookDelivery;
use App\Telegram\Models\TelegramConnection;
use Common\Logging\Schedule\ScheduleLogItem;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class MonitorAdminNotificationIncidents extends Command
{
    protected $signature = 'notifications:monitor-incidents';

    protected $description = 'Detect and clear aggregated admin notification incidents';

    public function handle(): int
    {
        $this->checkWebhooks();
        $this->checkFailedJobs();
        $this->checkScheduler();
        $this->checkTelegram();

        return self::SUCCESS;
    }

    private function checkWebhooks(): void
    {
        $recent = ChapaWebhookDelivery::query()->where('received_at', '>=', now()->subMinutes(30));
        AdminOperationalIncident::recordSignal(
            AdminOperationalSignal::WebhookSignatures,
            (clone $recent)->where('signature_valid', false)->where('failure_reason', 'invalid_signature')->count() >= 10,
        );
        AdminOperationalIncident::recordSignal(
            AdminOperationalSignal::WebhookFailures,
            $recent->where('signature_valid', true)->where('failure_reason', 'verification_error')
                ->whereNotNull('tx_ref')->distinct()->count('tx_ref') >= 3,
        );
    }

    private function checkFailedJobs(): void
    {
        if (!Schema::hasTable('failed_jobs')) {
            return;
        }

        $recent = DB::table('failed_jobs')->where('failed_at', '>=', now()->subMinutes(30));
        AdminOperationalIncident::recordSignal(
            AdminOperationalSignal::MailFailures,
            (clone $recent)->where('queue', 'mail')->count() >= 3,
        );
        AdminOperationalIncident::recordSignal(
            AdminOperationalSignal::QueueFailures,
            $recent->where('queue', '<>', 'mail')->count() >= 5,
        );
    }

    private function checkScheduler(): void
    {
        // Ignore a new installation before there is a scheduler baseline.
        if (ScheduleLogItem::query()->exists()) {
            AdminOperationalIncident::recordSignal(
                AdminOperationalSignal::SchedulerHeartbeat,
                !ScheduleLogItem::scheduleRanInLast30Minutes(),
            );
        }
    }

    private function checkTelegram(): void
    {
        $degraded = TelegramConnection::query()->where('notifications_enabled', true)
            ->where('consecutive_failures', '>=', 3)
            ->where('last_failed_at', '>=', now()->subHour())
            ->limit(2)->count() >= 2;
        AdminOperationalIncident::recordSignal(AdminOperationalSignal::TelegramDelivery, $degraded);
    }
}
