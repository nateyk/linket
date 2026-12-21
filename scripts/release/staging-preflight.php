<?php

declare(strict_types=1);

// Read-only, invoked over the pinned QA SSH connection from the dispatch workflow.
ini_set('display_errors', '0');
error_reporting(0);
ob_start();

$checks = [];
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

    $references = json_decode(base64_decode((string) getenv('PREFLIGHT_REFERENCES_B64'), true) ?: '{}', true) ?: [];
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

    $queue = config('queue.default');
    $queueIdentity = $queue === 'redis'
        ? $redisIdentity((string) (config('queue.connections.redis.connection') ?: 'default'))
        : null;
    $queueDatabase = config('queue.connections.database.connection') ?: config('database.default');
    $checks['queue_isolation'] = $queue === 'sync'
        || ($queue === 'database' && $queueDatabase === config('database.default') && $checks['database_isolation'])
        || ($queueIdentity !== null && $isolated('queue', [$queueIdentity]));

    $mailer = config('mail.default');
    $mailHost = strtolower((string) config('mail.mailers.smtp.host'));
    $checks['notification_sink'] = in_array($mailer, ['array', 'log'], true)
        || ($mailer === 'smtp' && in_array($mailHost, ['localhost', '127.0.0.1', 'mailpit', 'mailhog', 'sandbox.smtp.mailtrap.io'], true));
    $checks['other_notification_channels_confirmed'] = ($references['notification_channels_confirmed'] ?? false) === true;

    $profiles = app(App\Payments\Chapa\ChapaMerchantProfiles::class);
    $checks['chapa_test_mode'] = $profiles->activeMode() === 'test'
        && App\Payments\Chapa\ChapaMerchantProfiles::modeForSecret($profiles->active(App\Payments\Chapa\ChapaProfileField::SecretKey)) === 'test'
        && ! config('services.chapa.payouts_enabled', false)
        && ! config('services.chapa.live_mode_switch_allowed', false);
} catch (Throwable) {
    $checks['runtime_inspection_complete'] = false;
}

ob_end_clean();
$ok = $checks !== [] && ! in_array(false, $checks, true) && isset($checks['chapa_test_mode']);
echo json_encode(['ok' => $ok, 'revision' => $revision, 'checks' => $checks], JSON_UNESCAPED_SLASHES).PHP_EOL;
exit($ok ? 0 : 1);
