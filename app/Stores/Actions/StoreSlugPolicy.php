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
        $ownerId = $this->ownerId($store);
        $owner = User::query()->find($ownerId);
        if (!$owner) {
            return false;
        }
        $plan = app(Entitlements::class)->planFor($owner);

        // Accounts without a subscription plan follow the existing Free fallback.
        return !$plan || $plan->free || $plan->system_key === 'free';
    }

    /** @return array{allowed: bool, free: bool, min_length: int, next_change_at: string|null} */
    public function describe(Store $store): array
    {
        $actor = Auth::user();
        $free = $this->isFreeStore($store) && !$actor?->hasPermission('admin');
        $cooldownUntil = $this->cooldownUntil($store, $free);

        return [
            'allowed' => $cooldownUntil === null && Gate::allows('update', $store)
                && $this->hasSlugPermission($actor, $free),
            'free' => $free,
            'min_length' => $this->minimumLength($free),
            'next_change_at' => $cooldownUntil?->toISOString(),
        ];
    }

    private function hasSlugPermission(?User $actor, bool $free): bool
    {
        if (!$actor) {
            return false;
        }
        return $free || $actor->hasPermission('admin') || $actor->getRestrictionValue('links.create', 'back_half');
    }

    private function cooldownUntil(Store $store, bool $free): ?\Carbon\CarbonInterface
    {
        if (!$free || !$store->back_half_changed_at) {
            return null;
        }
        $next = $store->back_half_changed_at->copy()->addDays(30);
        return now()->lt($next) ? $next : null;
    }

    private function minimumLength(bool $free): int
    {
        return max($free ? 5 : 1, (int) settings('links.back_half_min', 5));
    }

    private function ownerId(Store $store): ?int
    {
        $id = Workspace::query()->whereKey($store->workspace_id)->value('owner_id') ?? $store->user_id;
        return $id === null ? null : (int) $id;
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
