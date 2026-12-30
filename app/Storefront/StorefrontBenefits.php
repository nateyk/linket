<?php

namespace App\Storefront;

use App\Entitlements\Entitlements;
use App\Models\User;
use App\Stores\Models\Store;
use Common\Workspaces\Models\Workspace;

class StorefrontBenefits
{
    public function forCreator(User $creator): array
    {
        $plan = $creator->getSubscriptionProduct();

        return $plan
            ? app(Entitlements::class)->benefitsFor($plan)
            : Entitlements::normalize(config('store.default_benefits', config('storefront.default_benefits', [])));
    }

    /**
     * A storefront consumes its workspace owner's allowance, regardless of
     * which authorized member created it. Retain attribution to user_id for
     * legacy rows whose workspace no longer exists.
     */
    public function storefrontCount(User $owner): int
    {
        return Store::query()
            ->whereNull('deleted_at')
            ->where(function ($query) use ($owner) {
                $query->whereIn('workspace_id', $owner->workspaces()->select('id'))
                    ->orWhere(function ($legacy) use ($owner) {
                        $legacy->where('user_id', $owner->id)
                            ->where(function ($orphan) {
                                $orphan->whereNull('workspace_id')
                                    ->orWhereNotIn('workspace_id', Workspace::query()->select('id'));
                            });
                    });
            })
            ->count();
    }
}
