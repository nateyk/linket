<?php

namespace App\Stores\Actions;

use App\Entitlements\Entitlements;
use App\Models\User;
use App\Stores\Models\Store;
use Common\Workspaces\Models\Workspace;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

final class StoreSlugPolicy
{
    public function isFreeStore(Store $store): bool
    {
        // Use the workspace owner's tier, not the delegated actor's tier.
        $ownerId = Workspace::query()->whereKey($store->workspace_id)->value('owner_id') ?? $store->user_id;
        $owner = User::query()->find($ownerId);
        $plan = $owner ? app(Entitlements::class)->planFor($owner) : null;

        // Accounts without a subscription plan follow the existing Free fallback.
        return $owner && (!$plan || $plan->free || $plan->system_key === 'free');
    }

    /** @return array{allowed: bool, free: bool, min_length: int, next_change_at: string|null} */
    public function describe(Store $store): array
    {
        $actor = Auth::user();
        $free = $this->isFreeStore($store) && !$actor?->hasPermission('admin');
        $next = $free ? $store->back_half_changed_at?->copy()->addDays(30) : null;
        $cooldown = $next && now()->lt($next);

        return [
            'allowed' => (bool) ($actor && Gate::allows('update', $store) && !$cooldown
                && ($free || $actor->hasPermission('admin') || $actor->getRestrictionValue('links.create', 'back_half'))),
            'free' => $free,
            'min_length' => max($free ? 5 : 1, (int) settings('links.back_half_min', 5)),
            'next_change_at' => $cooldown ? $next->toISOString() : null,
        ];
    }

    public function validateChange(Store $store, ?string $slug): void
    {
        $policy = $this->describe($store);
        if (!$slug || mb_strlen($slug) < $policy['min_length']) {
            throw ValidationException::withMessages([
                'back_half' => __('The storefront URL must contain at least :min characters.', ['min' => $policy['min_length']]),
            ]);
        }
        if ($policy['next_change_at']) {
            throw ValidationException::withMessages([
                'back_half' => __('Free storefront URLs can be changed once every 30 days. Try again on :date.', ['date' => $policy['next_change_at']]),
            ]);
        }
    }
}
