<?php

declare(strict_types=1);

// Read-only, invoked over the pinned QA SSH connection from the dispatch workflow.
ini_set('display_errors', '0');
error_reporting(0);
ob_start();

$checks = [];
$diagnostics = [];
$revision = null;

try {
    require getcwd().'/vendor/autoload.php';
    $app = require getcwd().'/bootstrap/app.php';
    $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

    $checks['staging_origin'] = strtolower(rtrim((string) config('app.url'), '/')) === 'https://linket.agrigebeya.com';
    if (! $checks['staging_origin']) {
        throw new RuntimeException('Unexpected origin');
    }

    $sha = is_file('RELEASE_SHA') ? trim((string) file_get_contents('RELEASE_SHA')) : '';
    $revision = preg_match('/^[a-f0-9]{40}$/D', $sha) ? $sha : null;
    $checks['release_revision'] = $revision !== null;

    // Advisory only. The workflow's script can be newer than the deployed
    // artifact, so use only existing Laravel/Sentry facilities here.
    $diagnostics['sentry'] = ['inspection_complete' => false];
    try {
        $projectMatches = static function (mixed $value, string $expected): bool {
            if (! is_string($value) || trim($value) === '') {
                return false;
            }

            try {
                return Sentry\Dsn::createFromString(trim($value))->getProjectId() === $expected;
            } catch (Throwable) {
                // SDK parser errors may contain the original DSN; never log them.
                return false;
            }
        };
        $traceRate = config('sentry.traces_sample_rate');
        $traceRate = is_numeric($traceRate) && (float) $traceRate >= 0 && (float) $traceRate <= 1
            ? (float) $traceRate
            : null;
        $configuredPublicPath = realpath(public_path());
        $artifactPublicPath = realpath(getcwd().'/public');
        $diagnostics['sentry'] = [
            'inspection_complete' => true,
            'release_sha_readable' => is_readable('RELEASE_SHA'),
            'configured_release_matches_artifact' => $revision !== null && config('sentry.release') === $revision,
            'configured_release_is_placeholder' => config('sentry.release') === 'xx',
            'laravel_project_matches' => $projectMatches(config('sentry.dsn'), '4512400565731408'),
            'react_project_matches' => $projectMatches(config('sentry.react_dsn'), '4512400565796944'),
            'backend_trace_sample_rate' => $traceRate,
            'environment_is_qa' => config('sentry.environment') === 'qa',
            'config_cached' => $app->configurationIsCached(),
            'cli_public_path_matches_artifact' => $configuredPublicPath !== false && $configuredPublicPath === $artifactPublicPath,
        ];
    } catch (Throwable) {
        // Telemetry diagnostic failure must not change required isolation checks.
    }

    $references = json_decode(base64_decode((string) getenv('PREFLIGHT_REFERENCES_B64'), true) ?: '{}', true) ?: [];
    foreach (['database', 'storage', 'cache', 'queue'] as $kind) {
        $values = $references[$kind] ?? null;
        $diagnostics[$kind.'_reference_present'] = is_array($values) && $values !== []
            && count(array_filter($values, static fn ($value) => is_string($value) && preg_match('/^[a-f0-9]{64}$/D', $value))) === count($values);
    }
    $fingerprint = static fn (array $parts): string => hash('sha256', json_encode($parts, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
    $isolated = static function (string $kind, array $identities) use ($references): bool {
        $production = $references[$kind] ?? null;
        if (! is_array($production) || $production === [] || $identities === []) {
            return false;
        }
        foreach ($production as $reference) {
            if (! is_string($reference) || ! preg_match('/^[a-f0-9]{64}$/D', $reference)) {
                return false;
            }
        }

        return array_intersect($identities, $production) === [];
    };

    $db = Illuminate\Support\Facades\DB::selectOne('SELECT DATABASE() AS db, @@hostname AS host, @@port AS port');
    $checks['database_connectivity'] = is_string($db->db) && $db->db !== '';
    $checks['database_isolation'] = $checks['database_connectivity']
        && $isolated('database', [$fingerprint(['mysql', strtolower($db->host), (string) $db->port, $db->db])]);

    $sharedStorage = realpath(storage_path());
    $storage = $sharedStorage ? [$fingerprint(['local', str_replace('\\', '/', $sharedStorage)])] : [];
    $storageKnown = $sharedStorage !== false;
    $backends = Common\Files\Uploads\Uploads::getAllBackends();
    foreach ($backends as $backend) {
        if ($backend->isLocal()) {
            foreach (Common\Files\Uploads\Uploads::getAllTypes() as $type) {
                if (! in_array($backend->id, $type->backendIds, true)) {
                    continue;
                }
                $location = new Common\Files\Uploads\UploadDiskLocation($type, $backend);
                $root = realpath($location->root);
                $storageKnown = $storageKnown && $root !== false;
                if ($root !== false) {
                    $storage[] = $fingerprint(['local', str_replace('\\', '/', $root)]);
                }
            }
        } elseif ($backend->isS3() && $backend->bucket()) {
            $endpoint = strtolower(rtrim((string) ($backend->config['endpoint'] ?? ''), '/'));
            $storage[] = $fingerprint(['s3', $endpoint, $backend->bucket()]);
        } else {
            $storageKnown = false;
        }
    }
    $checks['storage_isolation'] = $storageKnown && $isolated('storage', array_unique($storage));
    $diagnostics['storage_locations_resolved'] = $storageKnown;

    $redisIdentity = static function (string $connection) use ($fingerprint): ?string {
        $redis = config('database.redis.'.$connection);
        if (! is_array($redis) || empty($redis['host']) || ! isset($redis['port'], $redis['database'])) {
            return null;
        }

        return $fingerprint(['redis', strtolower((string) $redis['host']), (string) $redis['port'], (string) $redis['database']]);
    };
    $cache = config('cache.default');
    $cacheIdentity = null;
    if ($cache === 'file') {
        $path = realpath((string) config('cache.stores.file.path'));
        $cacheIdentity = $path ? $fingerprint(['file', str_replace('\\', '/', $path)]) : null;
    } elseif ($cache === 'redis') {
        $cacheIdentity = $redisIdentity((string) (config('cache.stores.redis.connection') ?: 'default'));
    }
    $checks['cache_isolation'] = $cache === 'array' || ($cacheIdentity !== null && $isolated('cache', [$cacheIdentity]));
    $diagnostics['cache_driver'] = in_array($cache, ['array', 'file', 'redis', 'database'], true) ? $cache : 'other';

    $queue = config('queue.default');
    $queueIdentity = $queue === 'redis'
        ? $redisIdentity((string) (config('queue.connections.redis.connection') ?: 'default'))
        : null;
    $queueDatabase = config('queue.connections.database.connection') ?: config('database.default');
    $checks['queue_isolation'] = $queue === 'sync'
        || ($queue === 'database' && $queueDatabase === config('database.default') && $checks['database_isolation'])
        || ($queueIdentity !== null && $isolated('queue', [$queueIdentity]));
    $diagnostics['queue_driver'] = in_array($queue, ['sync', 'database', 'redis'], true) ? $queue : 'other';

    $mailer = config('mail.default');
    $mailHost = strtolower((string) config('mail.mailers.smtp.host'));
    $checks['notification_sink'] = in_array($mailer, ['array', 'log'], true)
        || ($mailer === 'smtp' && in_array($mailHost, ['localhost', '127.0.0.1', 'mailpit', 'mailhog', 'sandbox.smtp.mailtrap.io'], true));
    $diagnostics['mail_driver'] = in_array($mailer, ['array', 'log', 'smtp', 'sendmail', 'ses', 'mailgun', 'postmark', 'resend'], true) ? $mailer : 'other';
    $checks['other_notification_channels_confirmed'] = ($references['notification_channels_confirmed'] ?? false) === true;

    $profiles = app(App\Payments\Chapa\ChapaMerchantProfiles::class);
    $mode = $profiles->activeMode();
    $diagnostics['chapa_mode'] = in_array($mode, ['test', 'live', 'unconfigured'], true) ? $mode : 'other';
    $checks['chapa_test_credential'] = App\Payments\Chapa\ChapaMerchantProfiles::modeForSecret(
        $profiles->active(App\Payments\Chapa\ChapaProfileField::SecretKey),
    ) === 'test';
    $checks['chapa_payouts_disabled'] = ! config('services.chapa.payouts_enabled', false);
    $checks['chapa_live_switch_disabled'] = ! config('services.chapa.live_mode_switch_allowed', false);
    $checks['chapa_test_mode'] = $mode === 'test' && $checks['chapa_test_credential']
        && $checks['chapa_payouts_disabled'] && $checks['chapa_live_switch_disabled'];
} catch (Throwable) {
    $checks['runtime_inspection_complete'] = false;
}

ob_end_clean();
$ok = $checks !== [] && ! in_array(false, $checks, true) && isset($checks['chapa_test_mode']);
echo json_encode(['ok' => $ok, 'revision' => $revision, 'checks' => $checks, 'diagnostics' => $diagnostics], JSON_UNESCAPED_SLASHES).PHP_EOL;
exit($ok ? 0 : 1);
