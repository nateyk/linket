<?php

namespace App\Support;

class SentryRelease
{
    public static function resolve(string $artifactPath, ?string $fallback = null): ?string
    {
        if (is_file($artifactPath) && is_readable($artifactPath)) {
            $sha = trim((string) file_get_contents($artifactPath));
            if (preg_match('/\A[0-9a-f]{40}\z/', $sha)) {
                return $sha;
            }
        }

        return $fallback;
    }
}
