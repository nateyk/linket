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

        return $path === '' ? $base : $base.'/'.ltrim($path, '/');
    }
}
