<?php

use Common\Settings\Settings;
use Illuminate\Support\Facades\Cache;

it('exposes only the dedicated React DSN to the browser', function () {
    config([
        'app.installed' => true,
        'sentry.dsn' => 'https://backend@example.invalid/1',
        'sentry.react_dsn' => 'https://frontend@example.invalid/2',
    ]);
    Cache::put('settings.public', collect(['logging.sentry_public' => 'stale']));

    try {
        $settings = new Settings();
        expect($settings->getUnflattened()['logging']['sentry_public'])
            ->toBe('https://frontend@example.invalid/2');
        expect(config('sentry.dsn'))->toBe('https://backend@example.invalid/1');
    } finally {
        Cache::forget('settings.public');
    }
});

it('does not fall back to the Laravel DSN when the React DSN is missing', function () {
    config([
        'app.installed' => true,
        'sentry.dsn' => 'https://backend@example.invalid/1',
        'sentry.react_dsn' => null,
    ]);
    Cache::put('settings.public', collect(['logging.sentry_public' => 'stale']));

    try {
        expect((new Settings())->get('logging.sentry_public'))->toBeNull();
    } finally {
        Cache::forget('settings.public');
    }
});
