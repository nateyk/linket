<?php

use App\Support\SentryRuntimeDiagnostics;

it('identifies configured distinct projects and exact artifact release without returning credentials', function () {
    $sha = str_repeat('a', 40);
    $checks = SentryRuntimeDiagnostics::checks([
        'dsn' => 'https://backend-key@example.invalid/1',
        'react_dsn' => 'https://frontend-key@example.invalid/2',
        'traces_sample_rate' => 0.1,
        'release' => $sha,
        'environment' => 'qa',
    ], $sha);

    expect(collect($checks)->pluck('ok')->unique()->all())->toBe([true])
        ->and(json_encode($checks))->not->toContain('backend-key', 'frontend-key', 'example.invalid');
});

it('flags missing and invalid inputs without logging their values', function () {
    $checks = SentryRuntimeDiagnostics::checks([
        'dsn' => 'invalid-private-token',
        'react_dsn' => null,
        'traces_sample_rate' => null,
        'release' => 'xx',
        'environment' => null,
    ], str_repeat('a', 40));

    expect(collect($checks)->pluck('ok')->unique()->all())->toBe([false])
        ->and(json_encode($checks))->not->toContain('invalid-private-token');
});

it('flags matching project IDs even when DSN keys differ and respects sample opt-out', function () {
    $checks = SentryRuntimeDiagnostics::checks([
        'dsn' => 'https://backend-key@example.invalid/2',
        'react_dsn' => 'https://other-key@example.invalid/2',
        'traces_sample_rate' => 0.0,
        'release' => str_repeat('b', 40),
        'environment' => 'production',
    ], str_repeat('a', 40));

    expect($checks['sentry_laravel_dsn']['ok'])->toBeTrue()
        ->and($checks['sentry_react_dsn']['ok'])->toBeTrue()
        ->and($checks['sentry_distinct_projects']['ok'])->toBeFalse()
        ->and($checks['sentry_backend_tracing']['ok'])->toBeFalse()
        ->and($checks['sentry_release_matches_artifact']['ok'])->toBeFalse();
});

it('reports custom sampler configuration without calling it and respects explicit tracing disable', function () {
    $settings = [
        'traces_sampler' => fn () => throw new LogicException('The diagnostic must not invoke the sampler'),
    ];

    expect(SentryRuntimeDiagnostics::checks($settings, null)['sentry_backend_tracing']['ok'])->toBeTrue();
    $settings['enable_tracing'] = false;
    expect(SentryRuntimeDiagnostics::checks($settings, null)['sentry_backend_tracing']['ok'])->toBeFalse();
});
