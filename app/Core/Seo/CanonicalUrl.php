<?php

namespace App\Core\Seo;

use Common\Core\AppUrl;

class CanonicalUrl
{
    /**
     * Platform content belongs to the configured platform origin, even
     * when the request arrived through an alias or a connected store domain.
     * Callers supply a route path, never a request URL.
     */
    public function platform(string $path = ''): string
    {
        $base = rtrim(app(AppUrl::class)->originalAppUrl ?? config('app.url'), '/');

        if ($path === '') {
            return $base;
        }

        $parsed = parse_url($path);
        $pathOnly = is_array($parsed) ? ($parsed['path'] ?? $path) : $path;
        if ($this->isPublicImagePath($pathOnly)) {
            return $this->publicImage($pathOnly)
                .(isset($parsed['query']) ? '?'.$parsed['query'] : '')
                .(isset($parsed['fragment']) ? '#'.$parsed['fragment'] : '');
        }

        return $base.'/'.ltrim($path, '/');
    }

    public function publicImage(string $path): string
    {
        return rtrim((string) config('app.public_images_url', 'https://media.link.et'), '/')
            .'/'.ltrim($path, '/');
    }

    public function blogListing(string $path, int $page, ?string $search = null): string
    {
        $query = array_filter([
            'search' => $search,
            'page' => $page > 1 ? $page : null,
        ], static fn ($value) => $value !== null && $value !== '');

        return $this->platform($path).($query ? '?'.http_build_query($query, '', '&', PHP_QUERY_RFC3986) : '');
    }

    /**
     * Route bundled public images through R2 while preserving user-uploaded,
     * platform storage, and third-party image URLs.
     */
    public function imageUrl(?string $url): ?string
    {
        if (!is_string($url) || trim($url) === '') {
            return null;
        }

        $url = trim($url);
        $parsed = parse_url($url);
        if (!is_array($parsed)) {
            return null;
        }

        $path = $parsed['path'] ?? $url;
        $platformUrl = app(AppUrl::class)->originalAppUrl ?? config('app.url');
        $platformHost = strtolower((string) parse_url($platformUrl, PHP_URL_HOST));
        $host = strtolower((string) ($parsed['host'] ?? ''));

        if (
            $this->isPublicImagePath($path)
            && ($host === '' || $host === $platformHost)
            && (!isset($parsed['scheme']) || in_array(strtolower($parsed['scheme']), ['http', 'https'], true))
        ) {
            return $this->publicImage($path)
                .(isset($parsed['query']) ? '?'.$parsed['query'] : '')
                .(isset($parsed['fragment']) ? '#'.$parsed['fragment'] : '');
        }

        return $url;
    }

    private function isPublicImagePath(string $path): bool
    {
        $decodedPath = rawurldecode($path);
        if (
            str_contains($decodedPath, '\\')
            || preg_match('~(^|/)\\.\\.(?:/|$)~', $decodedPath) === 1
        ) {
            return false;
        }

        $path = ltrim($path, '/');

        return str_starts_with($path, 'images/')
            || str_starts_with($path, 'favicon/')
            || preg_match('/^favicon(?:-dark)?\.(?:svg|ico)$/i', $path) === 1;
    }

    public function resolveImageUrlsInHtml(string $html): string
    {
        $resolved = preg_replace_callback(
            "~(<img\\b[^>]*?\\bsrc\\s*=\\s*)([\"'])([^\"']*)\\2~i",
            function (array $matches): string {
                $source = html_entity_decode($matches[3], ENT_QUOTES | ENT_HTML5, 'UTF-8');
                $source = $this->imageUrl($source) ?? $source;

                return $matches[1].$matches[2]
                    .htmlspecialchars($source, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')
                    .$matches[2];
            },
            $html,
        );

        return $resolved ?? $html;
    }

    /**
     * Use the store's assigned domain, or the configured default store
     * origin. Unassigned stores can be visited through multiple connected
     * domains; the incoming host must not select their canonical URL.
     */
    public function storefront(array $store): string
    {
        $path = rawurlencode((string) $store['back_half']);
        $assignedHost = !empty($store['domain_id'])
            ? ($store['domain']['host'] ?? null)
            : null;
        $base = $assignedHost ?: settings('custom_domains.default_host');

        return $base ? rtrim($base, '/').'/'.$path : $this->platform($path);
    }

    public function product(array $store, int $productId): string
    {
        return $this->storefront($store).'/products/'.$productId;
    }

    public function service(array $store, string $slug): string
    {
        return $this->storefront($store).'/services/'.rawurlencode($slug);
    }
}
