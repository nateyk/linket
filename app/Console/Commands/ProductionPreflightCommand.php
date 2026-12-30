<?php

namespace App\Console\Commands;

use App\Console\QueueRuntimePolicy;
use App\Support\SentryRelease;
use App\Support\SentryRuntimeDiagnostics;
use Common\Logging\Schedule\ScheduleHealthCommand;
use Common\Logging\Schedule\ScheduleLogItem;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Redis;
use Illuminate\Support\Facades\Schema;
use Laravel\Horizon\Contracts\MasterSupervisorRepository;
use Throwable;

class ProductionPreflightCommand extends Command
{
    protected $signature = 'linket:production-preflight
                            {--json : Output machine-readable JSON}
                            {--strict : Fail when optional local-only allowances are missing (use on production hosts)}';

    protected $description = 'Read-only production readiness preflight. Reports PASS/FAIL per requirement without printing secrets.';

    public function handle(): int
    {
        $checks = [];
        $failed = false;
        $strict = (bool) $this->option('strict') || app()->isProduction();

        $add = function (string $name, bool $ok, string $detail = '', bool $required = true) use (&$checks, &$failed): void {
            $checks[] = [
                'check' => $name,
                'status' => $ok ? 'PASS' : 'FAIL',
                'ok' => $ok,
                'required' => $required,
                'detail' => $detail,
            ];
            if (! $ok && $required) {
                $failed = true;
            }
        };

        $this->checkAppEnv($add, $strict);
        $this->checkDatabase($add);
        $this->checkRequiredMigrations($add);
        $this->checkRedisAndQueue($add, $strict);
        $this->checkQueueWorkerMode($add, $strict);
        $this->checkHorizon($add, $strict);
        $this->checkScheduler($add, $strict);
        $this->checkStorage($add);
        $this->checkOperationalDiagnostics($add);
        $sentryChecks = SentryRuntimeDiagnostics::checks(
            config('sentry', []),
            SentryRelease::resolve(base_path('RELEASE_SHA')),
        );
        foreach ($sentryChecks as $name => $check) {
            $add($name, $check['ok'], $check['detail'], false);
        }

        if ($this->option('json')) {
            $this->line(json_encode([
                'ok' => ! $failed,
                'environment' => app()->environment(),
                'checks' => $checks,
            ], JSON_PRETTY_PRINT));
        } else {
            $this->info('Linket production preflight');
            foreach ($checks as $check) {
                $mark = $check['ok'] ? 'PASS' : 'FAIL';
                $req = $check['required'] ? 'required' : 'advisory';
                $this->line(sprintf(' [%s] %-36s (%s) %s', $mark, $check['check'], $req, $check['detail']));
            }
            $this->newLine();
            $this->line($failed ? 'Result: FAIL' : 'Result: PASS');
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkAppEnv(callable $add, bool $strict): void
    {
        $appKey = config('app.key');
        $add(
            'app_key_present',
            filled($appKey),
            filled($appKey) ? 'configured' : 'missing',
        );

        $add(
            'app_url_present',
            filled(config('app.url')),
            (string) config('app.url'),
        );

        if ($strict) {
            $add(
                'app_env_production',
                app()->environment('production'),
                'env='.app()->environment(),
            );
            $add(
                'app_debug_disabled',
                config('app.debug') === false,
                config('app.debug') ? 'APP_DEBUG must be false' : 'false',
            );
            $add(
                'app_url_https',
                str_starts_with((string) config('app.url'), 'https://'),
                (string) config('app.url'),
            );
        } else {
            $add(
                'local_non_production_ok',
                ! app()->isProduction(),
                'env='.app()->environment().' (strict production rules skipped)',
                false,
            );
        }
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkDatabase(callable $add): void
    {
        try {
            DB::connection()->getPdo();
            DB::select('SELECT 1');
            $add('db_connect', true, DB::connection()->getDatabaseName() ?: 'connected');
        } catch (Throwable $e) {
            $add('db_connect', false, $this->sanitize($e->getMessage()));
        }
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkRequiredMigrations(callable $add): void
    {
        $required = [
            '2026_10_30_130933_create_storefront_payment_disputes_table',
            '2026_10_30_132249_add_lifecycle_and_events_to_storefront_payment_disputes',
        ];

        try {
            $ran = DB::table(config('database.migrations.table', 'migrations'))->pluck('migration')->all();
            $missing = array_values(array_diff($required, $ran));
            $add(
                'dispute_migrations_applied',
                $missing === [],
                $missing === [] ? 'dispute tables present' : 'missing: '.implode(', ', $missing),
            );

            $add(
                'dispute_schema',
                Schema::hasTable('storefront_payment_disputes')
                    && Schema::hasColumn('storefront_payment_disputes', 'lifecycle_status')
                    && Schema::hasTable('storefront_payment_dispute_events'),
                Schema::hasTable('storefront_payment_disputes') ? 'lifecycle + events ready' : 'tables missing',
            );

            $migrator = app('migrator');
            $files = $migrator->getMigrationFiles(database_path('migrations'));
            if (is_dir(base_path('common/foundation/database/migrations'))) {
                $files = array_merge($files, $migrator->getMigrationFiles(base_path('common/foundation/database/migrations')));
            }
            $pending = count(array_diff(array_keys($files), $ran));
            $add('no_pending_migrations', $pending === 0, $pending === 0 ? 'none' : "{$pending} pending");
        } catch (Throwable $e) {
            $add('dispute_migrations_applied', false, $this->sanitize($e->getMessage()));
        }
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkRedisAndQueue(callable $add, bool $strict): void
    {
        $queue = (string) config('queue.default');
        $add(
            'queue_driver',
            $strict ? $queue === 'redis' : in_array($queue, ['redis', 'sync', 'database'], true),
            "QUEUE_CONNECTION={$queue}",
            $strict,
        );

        $redisRequired = QueueRuntimePolicy::requiresRedis(
            $queue,
            (string) config('cache.default'),
            (string) config('session.driver'),
        );

        if (! $redisRequired) {
            $add('redis_connect', true, 'not required by the selected queue, cache, or session drivers', false);

            return;
        }

        try {
            $pong = Redis::connection()->ping();
            $ok = $pong === true || $pong === 1 || str_contains(strtoupper((string) $pong), 'PONG');
            $add('redis_connect', $ok, $ok ? 'reachable' : 'unexpected ping response');
        } catch (Throwable $e) {
            $add('redis_connect', false, $this->sanitize($e->getMessage()), $strict || $queue === 'redis');
        }
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkQueueWorkerMode(callable $add, bool $strict): void
    {
        $queue = (string) config('queue.default');

        if ($queue !== 'redis') {
            $add('queue_worker_mode', true, "not required for QUEUE_CONNECTION={$queue}", false);

            return;
        }

        $workerMode = (string) config('app.queue_worker_mode', QueueRuntimePolicy::WORKER_MODE_HORIZON);
        $supported = QueueRuntimePolicy::supportsWorkerMode($workerMode);
        $detail = $supported
            ? "{$workerMode}; verify its Horizon service or locked cron entry on the host"
            : 'unsupported mode (expected horizon or bounded-cron)';

        $add('queue_worker_mode', $supported, $detail, $strict);
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkHorizon(callable $add, bool $strict): void
    {
        $queue = (string) config('queue.default');
        $workerMode = (string) config('app.queue_worker_mode', QueueRuntimePolicy::WORKER_MODE_HORIZON);

        if (! QueueRuntimePolicy::usesHorizon($queue, $workerMode)) {
            $detail = match (true) {
                $queue === 'redis' && $workerMode === QueueRuntimePolicy::WORKER_MODE_BOUNDED_CRON
                    => 'Redis queue uses the bounded cron worker; Horizon is not used',
                $queue === 'sync' => 'queue is sync; Horizon not required',
                $queue === 'database' => 'database queue; Horizon not required; queue:work must be supervised separately',
                default => "QUEUE_CONNECTION={$queue}; Horizon is not used",
            };
            $add('horizon_workers', true, $detail, false);

            return;
        }

        try {
            $masters = app(MasterSupervisorRepository::class)->all();
            $status = empty($masters)
                ? 'inactive'
                : (collect($masters)->every(fn ($master) => $master->status === 'paused') ? 'paused' : 'running');
            $add(
                'horizon_workers',
                $status === 'running',
                $status,
                $strict,
            );
        } catch (Throwable $e) {
            $add('horizon_workers', false, $this->sanitize($e->getMessage()), $strict);
        }
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkScheduler(callable $add, bool $strict): void
    {
        try {
            $events = collect(app(\Illuminate\Console\Scheduling\Schedule::class)->events())
                ->map(fn ($event) => (string) ($event->command ?? $event->description ?? ''))
                ->implode("\n");

            $add(
                'scheduler_marketplace_reconcile_registered',
                str_contains($events, 'marketplace:reconcile'),
                'marketplace:reconcile',
            );
        } catch (Throwable) {
            $add('scheduler_marketplace_reconcile_registered', false, 'Unable to inspect scheduler registration');
        }

        try {
            $heartbeatOk = ScheduleLogItem::scheduleRanInLast30Minutes();
            $heartbeat = ScheduleLogItem::query()
                ->whereIn('command', [ScheduleHealthCommand::class, (new ScheduleHealthCommand())->getName()])
                ->latest('ran_at')
                ->value('ran_at');

            $add(
                'scheduler_heartbeat',
                $heartbeatOk,
                $heartbeatOk ? 'schedule health recent' : 'no recent schedule:be-health',
                $strict,
            );
            $add(
                'scheduler_last_heartbeat',
                true,
                $heartbeat ? (string) $heartbeat : 'never',
                false,
            );
        } catch (Throwable) {
            $add('scheduler_heartbeat', false, 'Unable to read scheduler heartbeat', $strict);
            $add('scheduler_last_heartbeat', false, 'unknown', false);
        }
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkStorage(callable $add): void
    {
        $storageProbe = storage_path('app/.production-preflight-probe');
        try {
            File::ensureDirectoryExists(dirname($storageProbe));
            File::put($storageProbe, (string) time());
            $ok = File::exists($storageProbe);
            File::delete($storageProbe);
            $add('storage_writable', $ok, storage_path('app'));
        } catch (Throwable $e) {
            $add('storage_writable', false, $this->sanitize($e->getMessage()));
        }

        $add(
            'private_product_storage_not_public',
            ! is_dir(public_path('digital-products')),
            public_path('digital-products'),
        );

        $manifest = public_path('build/manifest.json');
        $add(
            'vite_manifest',
            File::exists($manifest) && File::size($manifest) > 100,
            File::exists($manifest) ? 'present' : 'missing',
            false,
        );
    }

    /**
     * @param  callable(string, bool, string=, bool=): void  $add
     */
    private function checkOperationalDiagnostics(callable $add): void
    {
        try {
            $failedJobs = Schema::hasTable('failed_jobs')
                ? (int) DB::table('failed_jobs')->count()
                : 0;
            $add('failed_jobs_count', true, (string) $failedJobs, false);
        } catch (Throwable) {
            $add('failed_jobs_count', false, 'Unable to read failed jobs; count unknown', false);
        }

        $this->checkDeliveryBacklogs($add);
    }

    private function checkDeliveryBacklogs(callable $add): void
    {
        // Inspect only: scheduled workers retain responsibility for retries.
        $backlogs = [
            'notification_outbox_backlog' => fn () => DB::table('notification_outbox')
                ->where(fn ($query) => $query->whereNull('processed_at')->orWhere('broadcast_pending', true)),
            'telegram_delivery_backlog' => fn () => DB::table('telegram_deliveries')
                ->whereIn('status', ['pending', 'sending']),
        ];

        foreach ($backlogs as $name => $query) {
            try {
                $pending = $query();
                $total = (clone $pending)->count();
                $due = $pending->where('available_at', '<=', now())->count();
                $add($name, true, "pending={$total}; due={$due} (diagnostic only)", false);
            } catch (Throwable) {
                $add($name, false, 'Unable to read delivery backlog; count unknown', false);
            }
        }
    }

    private function sanitize(string $msg): string
    {
        $msg = preg_replace('/password[^;]*=[^; ]+/i', 'password=***', $msg) ?? $msg;
        $msg = preg_replace('/APP_KEY[^ ]*/i', 'APP_KEY=***', $msg) ?? $msg;
        $msg = preg_replace('/VERIFY_ET_[A-Z_]+=\S+/i', 'VERIFY_ET_*=***', $msg) ?? $msg;
        $msg = preg_replace('/whsec_[A-Za-z0-9]+/', 'whsec_***', $msg) ?? $msg;

        return mb_strimwidth($msg, 0, 220, '…');
    }
}
