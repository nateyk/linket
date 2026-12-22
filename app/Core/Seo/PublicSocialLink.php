<?php

namespace App\Core\Seo;

final class PublicSocialLink
{
    public static function isGenericHomepage(string $url): bool
    {
        $parts = parse_url($url);
        if (! is_array($parts) || ! in_array(strtolower($parts['scheme'] ?? ''), ['http', 'https'], true)) {
            return false;
        }

        $host = preg_replace('/^www\./i', '', strtolower($parts['host'] ?? ''));

        return in_array($host, ['facebook.com', 'instagram.com', 'twitter.com', 'x.com', 'youtube.com', 'linkedin.com'], true)
            && in_array($parts['path'] ?? '', ['', '/'], true);
    }
}
