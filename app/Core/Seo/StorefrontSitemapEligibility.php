<?php

namespace App\Core\Seo;

use App\Analytics\Actions\GetMonthlyClicks;
use App\Biolinks\Models\Biolink;
use App\Links\Controllers\FallbackRouteController;
use App\Links\Models\Link;
use App\Stores\Models\Store;
use Illuminate\Database\Eloquent\Builder;

class StorefrontSitemapEligibility
{
    private const RESERVED_PATHS = [
        ...FallbackRouteController::CLIENT_ROUTES,
        'hc', 'pricing', 'my-portal', 'my-protal', 'my-order', 'agent',
        'account-settings', 'notifications', 'verify-email', 'suspended',
        'install', 'csrf-token', 'api-docs', 'sw.js', 'sitemap.xml', 'robots.txt',
    ];

    public function query(): Builder
    {
        return Biolink::query()
            ->whereNull('password')
            ->where(fn (Builder $query) => $this->platformDomain($query))
            ->where(fn (Builder $query) => $query->whereNull('expires_at')->orWhere('expires_at', '>=', now()))
            ->where(fn (Builder $query) => $query->whereNull('activates_at')->orWhere('activates_at', '<=', now()))
            ->with(['user.roles', 'user.subscriptions', 'user.bans', 'rules']);
    }

    public function allows(Store $store): bool
    {
        return $this->hasEligibleOwner($store)
            && $this->hasCanonicalPlatformPath($store)
            && !$this->hasExpiredClickRule($store)
            && !$this->hasExhaustedQuota($store)
            && !$this->hasSlugCollision($store);
    }

    private function hasEligibleOwner(Store $store): bool
    {
        return $store->user !== null && !$store->user->isBanned();
    }

    private function hasCanonicalPlatformPath(Store $store): bool
    {
        $slug = $store->back_half;
        if (!$this->isValidSlug($slug)) {
            return false;
        }

        $urls = app(CanonicalUrl::class);

        return $urls->storefront(['back_half' => $slug, 'domain_id' => $store->domain_id]) === $urls->platform(rawurlencode($slug));
    }

    private function isValidSlug(?string $slug): bool
    {
        if ($slug === null || !preg_match('/^[a-zA-Z0-9_-]+$/D', $slug)) {
            return false;
        }

        return !in_array(strtolower($slug), self::RESERVED_PATHS, true);
    }

    private function hasExpiredClickRule(Store $store): bool
    {
        return $store->rules->contains(fn ($rule) => $rule->type === 'exp_clicks' && (int) $rule->key <= $store->clicks_count);
    }

    private function hasExhaustedQuota(Store $store): bool
    {
        // Guest access checks the creator quota without the generating admin's
        // workspace. Do not invoke notification-producing access policy here.
        $quota = $store->user->getRestrictionValue('links.create', 'click_count');

        return $quota !== null && $quota < app(GetMonthlyClicks::class)->forUser($store->user);
    }

    private function hasSlugCollision(Store $store): bool
    {
        // Short links take precedence over storefronts in public routing.
        $domain = fn (Builder $query) => $this->platformDomain($query);
        $slug = $store->back_half;

        return Link::query()->where('back_half', $slug)->where($domain)->exists()
            || Biolink::query()->where('back_half', $slug)->where($domain)->whereKeyNot($store->id)->exists();
    }

    private function platformDomain(Builder $query): Builder
    {
        return $query->whereNull('domain_id')->orWhere('domain_id', 0);
    }
}
