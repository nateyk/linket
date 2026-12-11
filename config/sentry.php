<?php

use App\Support\SentryRelease;

return [
    // Browser telemetry must use its own Sentry project, never the server DSN.
    'react_dsn' => env('SENTRY_REACT_DSN'),
    'release' => SentryRelease::resolve(base_path('RELEASE_SHA'), env('SENTRY_RELEASE')),
];
