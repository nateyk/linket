<?php

namespace App\Core\Seo;

use Common\Domains\CustomDomain;
use Illuminate\Http\Request;
use Common\Core\AppUrl;

class CustomSitemapDomain
{
    public function resolve(Request $request): ?CustomDomain
    {
        if (!config('app.enable_custom_domains') || !config('app.dynamic_app_url')) {
            return null;
        }

        $host = strtolower($request->getHost());
        if ($this->isSharedHost($host)) {
            return null;
        }

        // AppUrl can match either bare hosts or scheme-qualified records.
        // Reject ambiguous registrations, even archived records, because the
        // existing router's raw domain lookup does not exclude archived rows.
        $matches = CustomDomain::withTrashed()
            ->whereIn('host', [$host, 'https://'.$host, 'http://'.$host])
            ->limit(2)->get();
        if ($matches->count() !== 1) {
            return null;
        }

        $domain = $matches->first();

        return $this->isEligible($domain, $request) ? $domain : null;
    }

    private function isSharedHost(string $host): bool
    {
        $appUrl = app(AppUrl::class);
        $platform = $appUrl->getHostFrom(app(CanonicalUrl::class)->platform());
        $default = settings('custom_domains.default_host');

        return $appUrl->getHostFrom($host) === $platform
            || ($default && $appUrl->getHostFrom($host) === $appUrl->getHostFrom($default));
    }

    private function isEligible(CustomDomain $domain, Request $request): bool
    {
        if (!$this->hasPrivateOwner($domain)) {
            return false;
        }

        return strcasecmp($domain->host, $request->getSchemeAndHttpHost()) === 0
            && preg_match('~^https?://[a-z0-9.-]+$~iD', $domain->host) === 1;
    }

    private function hasPrivateOwner(CustomDomain $domain): bool
    {
        if ($domain->trashed()) {
            return false;
        }

        return !$domain->global && (bool) $domain->user_id;
    }
}
