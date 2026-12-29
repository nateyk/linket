<?php

namespace App\Core\Seo;

final class PublicNavigationLink
{
    public static function isLegacyPortalRoot(string $url, string $baseUrl): bool
    {
        if (preg_match('~^/(?:myportal|my-portal|my-protal)/?$~D', $url)) {
            return true;
        }
        if (! preg_match('~^https?://~i', $url)) {
            return false;
        }

        $parts = parse_url($url);
        $base = parse_url($baseUrl);
        if (! is_array($parts) || ! is_array($base)) {
            return false;
        }

        return self::origin($parts) === self::origin($base)
            && preg_match('~^/(?:myportal|my-portal|my-protal)/?$~D', $parts['path'] ?? '')
            && ($parts['query'] ?? '') === ''
            && ($parts['fragment'] ?? '') === '';
    }

    private static function origin(array $parts): array
    {
        $scheme = strtolower($parts['scheme'] ?? '');

        return [
            $scheme,
            strtolower($parts['host'] ?? ''),
            $parts['port'] ?? ($scheme === 'https' ? 443 : 80),
        ];
    }
}
