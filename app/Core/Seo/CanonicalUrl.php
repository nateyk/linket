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
