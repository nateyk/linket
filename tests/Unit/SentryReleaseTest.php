<?php

use App\Support\SentryRelease;
use Symfony\Component\Process\Process;

it('prefers a valid artifact revision over an environment placeholder', function () {
    $path = tempnam(sys_get_temp_dir(), 'linket-release-');
    try {
        $sha = str_repeat('a', 40);
        file_put_contents($path, $sha . PHP_EOL);
        expect(SentryRelease::resolve($path, 'xx'))->toBe($sha);
        file_put_contents($path, 'not-a-sha');
        expect(SentryRelease::resolve($path, 'local'))->toBe('local');
    } finally {
        unlink($path);
    }

    expect(SentryRelease::resolve($path))->toBeNull();
});

it('preserves the root application Sentry release during real bootstrap', function () {
    $expected = SentryRelease::resolve(base_path('RELEASE_SHA'), env('SENTRY_RELEASE'));

    expect(config('sentry.release'))->toBe($expected);
});

it('preserves the root Sentry release when building a fresh config cache', function () {
    $directory = sys_get_temp_dir().'/linket-sentry-cache-'.bin2hex(random_bytes(8));
    mkdir($directory, 0700);
    $cache = $directory.'/config.php';
    $fallback = str_repeat('b', 40);

    try {
        $process = new Process([PHP_BINARY, 'artisan', 'config:cache'], base_path(), [
            'APP_CONFIG_CACHE' => $cache,
            'APP_ENV' => 'testing',
            'SENTRY_RELEASE' => $fallback,
            'SENTRY_DSN' => '',
            'SENTRY_LARAVEL_DSN' => '',
            'SENTRY_REACT_DSN' => '',
            'SENTRY_TRACES_SAMPLE_RATE' => '0',
        ], timeout: 60);
        $process->run();

        // Do not print process output or the generated configuration.
        expect($process->isSuccessful())->toBeTrue()
            ->and(is_file($cache))->toBeTrue();

        $cached = require $cache;
        expect($cached['sentry']['release'] ?? null)
            ->toBe(SentryRelease::resolve(base_path('RELEASE_SHA'), $fallback));
    } finally {
        if (is_file($cache)) {
            unlink($cache);
        }
        rmdir($directory);
    }
});
