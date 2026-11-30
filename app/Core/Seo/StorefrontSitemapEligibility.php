<?php

namespace App\Core\Seo;

use App\Analytics\Actions\GetMonthlyClicks;
use App\Biolinks\Models\Biolink;
use App\Links\Controllers\FallbackRouteController;
use App\Links\Models\Link;
use Illuminate\Database\Eloquent\Builder;

class StorefrontSitemapEligibility
{
    public function query(): Builder
    {
        return Biolink::query()
            ->whereNull('password')
            ->where(fn (Builder $query) => $query->whereNull('domain_id')->orWhere('domain_id', 0))
            ->where(fn (Builder $query) => $query->whereNull('expires_at')->orWhere('expires_at', '>=', now()))
            ->where(fn (Builder $query) => $query->whereNull('activates_at')->orWhere('activates_at', '<=', now()))
            ->with(['user', 'rules']);
    }

    public function allows(Biolink $store): bool
    {
        if (!$store->user || $store->user->isBanned()) {
            return false;
        }

        $slug = $store->back_half;
        if (!is_string($slug) || !preg_match('/^[a-zA-Z0-9_-]+$/D', $slug)
            || in_array(strtolower($slug), [...FallbackRouteController::CLIENT_ROUTES, 'hc', 'pricing', 'my-portal', 'my-protal', 'my-order', 'agent', 'account-settings', 'notifications', 'verify-email', 'suspended', 'install', 'csrf-token', 'api-docs', 'sw.js'], true)) {
            return false;
        }

        // Only URLs on the platform sitemap's own canonical origin belong here.
        $urls = app(CanonicalUrl::class);
        if ($urls->storefront(['back_half' => $slug, 'domain_id' => $store->domain_id]) !== $urls->platform(rawurlencode($slug))) {
            return false;
        }

        if ($store->rules->contains(fn ($rule) => $rule->type === 'exp_clicks' && (int) $rule->key <= $store->clicks_count)) {
            return false;
        }

        // The guest route checks the creator's quota, not the generating admin's
        // workspace. Read it without invoking notification-producing policy code.
        $quota = $store->user->getRestrictionValue('links.create', 'click_count');
        if ($quota !== null && $quota < app(GetMonthlyClicks::class)->forUser($store->user)) {
            return false;
        }

        // Short links win over storefronts in the public fallback controller.
        // Ambiguous storefront slugs are also excluded until resolved.
        $platformDomain = fn (Builder $query) => $query->whereNull('domain_id')->orWhere('domain_id', 0);
        return !Link::query()->where('back_half', $slug)->where($platformDomain)->exists()
            && !Biolink::query()->where('back_half', $slug)->where($platformDomain)->whereKeyNot($store->id)->exists();
    }
}
