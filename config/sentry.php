<?php

use App\Support\SentryRelease;
use App\TelegramAccess\TelegramAccessTelemetry;

return [
    // Dedicated Telegram access routes and commands carry private identity data.
    'before_send' => [TelegramAccessTelemetry::class, 'error'],
    'before_send_transaction' => [TelegramAccessTelemetry::class, 'transaction'],
    // Browser telemetry must use its own Sentry project, never the server DSN.
    'react_dsn' => env('SENTRY_REACT_DSN'),
    'release' => SentryRelease::resolve(base_path('RELEASE_SHA'), env('SENTRY_RELEASE')),
];
