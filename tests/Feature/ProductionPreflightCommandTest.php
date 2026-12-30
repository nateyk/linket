<?php

use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Redis;

it('reports pass fail checks without leaking secrets', function () {
    $exit = Artisan::call('linket:production-preflight');
    $output = Artisan::output();

    expect($exit)->toBe(0)
        ->and($output)->toContain('Linket production preflight')
        ->and($output)->toContain('[PASS]')
        ->and($output)->toContain('dispute_migrations_applied')
        ->and($output)->toContain('Result:');

    Artisan::call('linket:production-preflight', ['--json' => true]);
    $json = Artisan::output();
    $payload = json_decode($json, true);

    expect($payload)->toBeArray()
        ->and($payload['checks'] ?? null)->toBeArray()
        ->and($json)->not->toMatch('/whsec_[A-Za-z0-9]{8,}/')
        ->and($json)->not->toContain('VERIFY_ET_API_KEY=')
        ->and(collect($payload['checks'])->pluck('check'))->toContain('redis_connect')
        ->and(collect($payload['checks'])->pluck('check'))->toContain('scheduler_marketplace_reconcile_registered')
        ->and(collect($payload['checks'])->pluck('check'))->toContain('notification_outbox_backlog', 'telegram_delivery_backlog')
        ->and(collect($payload['checks'])->pluck('check'))->toContain('sentry_laravel_dsn', 'sentry_react_dsn', 'sentry_distinct_projects', 'sentry_backend_tracing', 'sentry_release_matches_artifact', 'sentry_environment_explicit')
        ->and(collect($payload['checks'])->filter(fn ($check) => str_starts_with($check['check'], 'sentry_') && $check['required'])->isEmpty())->toBeTrue()
        ->and(collect($payload['checks'])->pluck('check'))->not->toContain('verify_et_webhook_signing_configured');

    foreach (collect($payload['checks'])->pluck('status') as $status) {
        expect(in_array($status, ['PASS', 'FAIL'], true))->toBeTrue();
    }
});

it('does not require Redis or Horizon for database queues with file cache and sessions', function () {
    config([
        'queue.default' => 'database',
        'cache.default' => 'file',
        'session.driver' => 'file',
    ]);

    Artisan::call('linket:production-preflight', ['--json' => true]);
    $payload = json_decode(Artisan::output(), true);
    $checks = collect($payload['checks'] ?? [])->keyBy('check');

    expect($checks->get('redis_connect'))
        ->toMatchArray(['status' => 'PASS', 'required' => false])
        ->and($checks->get('horizon_workers'))
        ->toMatchArray(['status' => 'PASS', 'required' => false])
        ->and($checks->get('horizon_workers')['detail'])
        ->toContain('queue:work must be supervised separately');
});

it('does not require Horizon when Redis queues use the bounded cron worker mode', function () {
    $redisConnection = Mockery::mock();
    $redisConnection->shouldReceive('ping')->once()->andReturn('PONG');
    Redis::shouldReceive('connection')->once()->andReturn($redisConnection);

    config([
        'queue.default' => 'redis',
        'cache.default' => 'file',
        'session.driver' => 'file',
        'app.queue_worker_mode' => 'bounded-cron',
    ]);

    Artisan::call('linket:production-preflight', ['--json' => true, '--strict' => true]);
    $payload = json_decode(Artisan::output(), true);
    $checks = collect($payload['checks'] ?? [])->keyBy('check');

    expect($checks->get('queue_driver'))
        ->toMatchArray(['status' => 'PASS', 'required' => true])
        ->and($checks->get('queue_worker_mode'))
        ->toMatchArray(['status' => 'PASS', 'required' => true])
        ->and($checks->get('horizon_workers'))
        ->toMatchArray(['status' => 'PASS', 'required' => false])
        ->and($checks->get('horizon_workers')['detail'])
        ->toContain('bounded cron worker');
});

it('reports unknown backlog counts instead of crashing when the database is unavailable', function () {
    $original = DB::getDefaultConnection();
    config(['database.connections.incident_probe' => [
        'driver' => 'sqlite',
        'database' => sys_get_temp_dir().'/missing-linket-'.bin2hex(random_bytes(8)).'.sqlite',
        'prefix' => '',
    ]]);
    DB::setDefaultConnection('incident_probe');

    try {
        $exit = Artisan::call('linket:production-preflight', ['--json' => true]);
        $payload = json_decode(Artisan::output(), true);
        $checks = collect($payload['checks'] ?? [])->keyBy('check');

        expect($exit)->toBe(1)
            ->and($payload['ok'])->toBeFalse()
            ->and($checks->get('db_connect')['status'])->toBe('FAIL')
            ->and($checks->get('failed_jobs_count')['detail'])->toContain('unknown')
            ->and($checks->get('notification_outbox_backlog')['detail'])->toContain('unknown')
            ->and($checks->get('telegram_delivery_backlog')['detail'])->toContain('unknown');
    } finally {
        DB::setDefaultConnection($original);
        DB::purge('incident_probe');
    }
});
