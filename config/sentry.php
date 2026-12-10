<?php

use App\Support\SentryRelease;

return [
    'release' => SentryRelease::resolve(base_path('RELEASE_SHA'), env('SENTRY_RELEASE')),
];
