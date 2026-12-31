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
use Common\Core\AppUrl;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\DB;

final class StoreAliasRedirect
{
    public function storefront(string $slug, ?Linkeable $direct = null): ?RedirectResponse
    {
        $store = $this->resolve($slug, $direct);
        return $store ? $this->redirect($store) : null;
    }

    public function product(string $slug, DigitalProduct $product): ?RedirectResponse
    {
        $store = $this->resolve($slug);
        if (!$store) {
            return null;
        }

        // The item must remain publicly listed on this exact storefront.
        app(PublicDigitalProducts::class)->product($store, $product);
        return $this->redirect($store, '/products/'.$product->id);
    }

    public function service(string $slug, string $service): ?RedirectResponse
    {
        $store = $this->resolve($slug);
        if (!$store) {
            return null;
        }

        app(PublicCreatorServices::class)->service($store, $service);
        return $this->redirect($store, '/services/'.rawurlencode($service));
    }

    public function services(string $slug): ?RedirectResponse
    {
        $store = $this->resolve($slug);
        return $store ? $this->redirect($store, query: ['section' => 'services']) : null;
    }

    /**
     * Never resolve a historical name on a private order/API/payment route.
     * Only public GET/HEAD route handlers call this method.
     */
    private function resolve(string $slug, ?Linkeable $direct = null): ?Store
    {
        if (!in_array(request()->method(), ['GET', 'HEAD'], true) || request()->boolean('preview')) {
            return null;
        }
        $scopes = $this->requestScopes();
        if (!$scopes || $this->servesAnyScope($direct, $scopes)) {
            return null;
        }

        $alias = $this->activeAlias($slug, $scopes);
        if (!$alias) {
            return null;
        }

        // Product/service routes have their own direct storefront lookup.
        $direct ??= Store::findForRendering($slug);
        if ($this->servesAnyScope($direct, $scopes)) {
            return null;
        }

        return $this->accessibleStore($alias->store_id, (int) $alias->domain_id);
    }

    private function activeAlias(string $slug, array $scopes): ?object
    {
        return DB::table('storefront_url_aliases')
            ->whereIn('domain_id', $scopes)
            ->where('back_half', $slug)
            ->where('expires_at', '>', now())
            ->orderByDesc('domain_id')
            ->first();
    }

    private function accessibleStore(int $id, int $scope): Store
    {
        $store = Store::query()->findOrFail($id);
        // The original domain must still be served by this storefront.
        abort_unless($this->servesScope($store, $scope), 404);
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

    private function servesAnyScope(?Linkeable $model, array $scopes): bool
    {
        if (!$model) {
            return false;
        }
        foreach ($scopes as $scope) {
            if ($this->servesScope($model, $scope)) {
                return true;
            }
        }
        return false;
    }

    private function servesScope(Linkeable $model, int $scope): bool
    {
        if ($model->domain_id !== null) {
            return (int) $model->domain_id === $scope;
        }
        if ($scope === 0) {
            return true;
        }
        return in_array($scope, app(PublicSlugNamespace::class)->domainScopes($model, null), true);
    }

    private function requestScopes(): array
    {
        $appUrl = app(AppUrl::class);
        $default = settings('custom_domains.default_host') ?: $appUrl->originalAppUrl;
        $scopes = [];
        if ($appUrl->matchedCustomDomain) {
            $scopes[] = (int) $appUrl->matchedCustomDomain->id;
        }
        if ($appUrl->requestHostMatches($default)) {
            $scopes[] = 0;
        }
        return $scopes;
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
