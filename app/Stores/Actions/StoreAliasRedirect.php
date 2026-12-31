<?php

namespace App\Stores\Actions;

use App\Core\Seo\CanonicalUrl;
use App\CreatorServices\PublicCreatorServices;
use App\Links\Actions\LinkeablePublicPolicy;
use App\Links\Actions\StorefrontPasswordAccess;
use App\Links\Exceptions\LinkRedirectFailed;
use App\Links\Models\Linkeable;
use App\Stores\Models\Store;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\PublicDigitalProducts;
use Illuminate\Http\RedirectResponse;

final class StoreAliasRedirect
{
    public function storefront(StoreAliasLocation $location, ?Linkeable $direct = null): ?RedirectResponse
    {
        $store = $this->resolve($location, $direct);
        return $store ? $this->redirect($store) : null;
    }

    public function product(StoreAliasLocation $location, DigitalProduct $product): ?RedirectResponse
    {
        $store = $this->resolve($location);
        if (!$store) {
            return null;
        }

        // The item must remain publicly listed on this exact storefront.
        app(PublicDigitalProducts::class)->product($store, $product);
        return $this->redirect($store, '/products/'.$product->id);
    }

    public function service(StoreAliasLocation $location, string $service): ?RedirectResponse
    {
        $store = $this->resolve($location);
        if (!$store) {
            return null;
        }

        app(PublicCreatorServices::class)->service($store, $service);
        return $this->redirect($store, '/services/'.rawurlencode($service));
    }

    public function services(StoreAliasLocation $location): ?RedirectResponse
    {
        $store = $this->resolve($location);
        return $store ? $this->redirect($store, query: ['section' => 'services']) : null;
    }

    private function resolve(StoreAliasLocation $location, ?Linkeable $direct = null): ?Store
    {
        $store = app(StoreAliasLookup::class)->find($location, $direct);
        return $store ? $this->accessibleStore($store) : null;
    }

    private function accessibleStore(Store $store): Store
    {
        $store->loadMissing(['user', 'domain', 'rules', 'pixels', 'appearance']);
        abort_unless(app(StorefrontPasswordAccess::class)->allows($store), 404);

        // Expiry/activation failures can carry retargeting destinations; an
        // old storefront URL must not redirect there or expose private state.
        try {
            abort_unless(app(LinkeablePublicPolicy::class)->isAccessible($store), 404);
        } catch (LinkRedirectFailed) {
            abort(404);
        }

        return $store;
    }

    private function redirect(Store $store, string $suffix = '', array $query = []): RedirectResponse
    {
        $url = app(CanonicalUrl::class)->storefront([
            'back_half' => $store->back_half,
            'domain_id' => $store->domain_id,
            'domain' => $store->domain ? ['host' => $store->domain->host] : null,
        ]);

        // Keep ordinary campaign and storefront tab parameters, never checkout
        // tokens, payment references, arbitrary redirects or preview credentials.
        $query += $this->publicQuery();

        return redirect()->away($url.$suffix.($query ? '?'.http_build_query($query, '', '&', PHP_QUERY_RFC3986) : ''), 302)
            ->header('Cache-Control', 'private, no-store')
            ->header('X-Robots-Tag', 'noindex, nofollow');
    }

    private function publicQuery(): array
    {
        $query = request()->only(['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'section']);
        return array_filter($query, fn ($value) => is_string($value) && strlen($value) <= 500);
    }
}
