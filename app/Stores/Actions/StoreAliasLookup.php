<?php

namespace App\Stores\Actions;

use App\Links\Models\Linkeable;
use App\Stores\Models\Store;
use Illuminate\Support\Facades\DB;

/** Resolves an active historical path, without granting access to its target. */
final class StoreAliasLookup
{
    public function find(StoreAliasLocation $location, ?Linkeable $direct = null): ?Store
    {
        if (!$location->scopes || $this->servesLocation($direct, $location)) {
            return null;
        }
        $alias = $this->activeAlias($location);
        if (!$alias) {
            return null;
        }

        // Product/service routes have their own direct store lookup.
        $direct ??= Store::findForRendering($location->slug);
        if ($this->servesLocation($direct, $location)) {
            return null;
        }

        $store = Store::query()->findOrFail($alias->store_id);
        // The original domain must still be served by this storefront.
        abort_unless($this->servesScope($store, (int) $alias->domain_id), 404);
        return $store;
    }

    private function activeAlias(StoreAliasLocation $location): ?object
    {
        return DB::table('storefront_url_aliases')
            ->whereIn('domain_id', $location->scopes)
            ->where('back_half', $location->slug)
            ->where('expires_at', '>', now())
            ->orderByDesc('domain_id')
            ->first();
    }

    private function servesLocation(?Linkeable $model, StoreAliasLocation $location): bool
    {
        if (!$model) {
            return false;
        }
        foreach ($location->scopes as $scope) {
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
}
