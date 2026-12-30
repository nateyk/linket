<?php

namespace App\Support;

use Sentry\Dsn;
use Throwable;

final class SentryRuntimeDiagnostics
{
    /**
     * Configuration-only checks, not a network or ingestion test. Never return
     * credentials, raw invalid inputs or exception messages.
     *
     * @return array<string, array{ok: bool, detail: string}>
     */
    public static function checks(array $settings, ?string $artifactRelease): array
    {
        $laravelProject = self::projectId($settings['dsn'] ?? null);
        $reactProject = self::projectId($settings['react_dsn'] ?? null);
        $distinct = $laravelProject !== null && $reactProject !== null && $laravelProject !== $reactProject;
        $releaseMatches = $artifactRelease !== null && ($settings['release'] ?? null) === $artifactRelease;
        $explicitEnvironment = is_string($settings['environment'] ?? null) && trim($settings['environment']) !== '';

        return [
            'sentry_laravel_dsn' => [
                'ok' => $laravelProject !== null,
                'detail' => $laravelProject !== null ? 'valid DSN configured' : 'missing or invalid backend DSN',
            ],
            'sentry_react_dsn' => [
                'ok' => $reactProject !== null,
                'detail' => $reactProject !== null ? 'valid DSN configured' : 'missing or invalid browser DSN; browser monitoring disabled or unavailable',
            ],
            'sentry_distinct_projects' => [
                'ok' => $distinct,
                'detail' => $distinct ? 'DSNs reference distinct project IDs' : 'verify separate Laravel and React project DSNs',
            ],
            'sentry_backend_tracing' => self::tracing($settings),
            'sentry_release_matches_artifact' => [
                'ok' => $releaseMatches,
                'detail' => $releaseMatches ? 'configured release matches RELEASE_SHA' : 'missing or mismatched artifact/config revision',
            ],
            'sentry_environment_explicit' => [
                'ok' => $explicitEnvironment,
                'detail' => $explicitEnvironment ? 'environment configured explicitly' : 'set SENTRY_ENVIRONMENT explicitly to separate QA and production',
            ],
        ];
    }

    private static function projectId(mixed $value): ?string
    {
        if (! is_string($value) || trim($value) === '') {
            return null;
        }

        try {
            $id = Dsn::createFromString(trim($value))->getProjectId();

            return ctype_digit($id) ? $id : null;
        } catch (Throwable) {
            // The SDK validation exception can contain the complete DSN.
            return null;
        }
    }

    /**
     * @return array{ok: bool, detail: string}
     */
    private static function tracing(array $settings): array
    {
        if (($settings['enable_tracing'] ?? null) === false) {
            return ['ok' => false, 'detail' => 'tracing explicitly disabled'];
        }

        if (is_callable($settings['traces_sampler'] ?? null)) {
            return ['ok' => true, 'detail' => 'custom sampler configured; verify sampled ingestion'];
        }

        $rate = $settings['traces_sample_rate'] ?? null;
        $enabled = is_numeric($rate) && (float) $rate > 0 && (float) $rate <= 1;

        return [
            'ok' => $enabled,
            'detail' => $enabled ? 'positive trace sample rate configured' : 'trace sampling disabled, missing or invalid',
        ];
    }
}
