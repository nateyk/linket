<?php

namespace App\Stores\Actions;

use App\Entitlements\Entitlements;
use App\Models\User;
use App\Stores\Models\Store;
use Common\Domains\CustomDomain;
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

    /**
     * Free suffix customization must not grant additional custom-domain access.
     * Preserve an existing permitted domain, including legacy null/default IDs.
     */
    public function validateFreeDomain(Store $store, array $data, bool $slugChanged): void
    {
        $domainId = array_key_exists('domain_id', $data) ? (int) $data['domain_id'] : (int) $store->domain_id;
        $domainChanged = $domainId !== (int) $store->domain_id;
        if (!$domainChanged && !$slugChanged) {
            return;
        }

        $this->validateDomainChangePermission($domainChanged);

        if ($domainId === 0) {
            return;
        }

        if (!$this->domainIsAvailable($store, $domainId)) {
            throw ValidationException::withMessages(['domain_id' => __('Select a domain available to this storefront.')]);
        }
    }

    private function validateDomainChangePermission(bool $domainChanged): void
    {
        if (!$domainChanged || $this->canSelectDomain()) {
            return;
        }

        throw ValidationException::withMessages(['domain_id' => __('You cannot change the storefront domain.')]);
    }

    private function canSelectDomain(): bool
    {
        return (bool) settings('custom_domains.allow_select')
            && (bool) Auth::user()?->getRestrictionValue('links.create', 'back_half');
    }

    private function domainIsAvailable(Store $store, int $domainId): bool
    {
        $domain = CustomDomain::query()->find($domainId);
        if (!$domain) {
            return false;
        }
        if ($domain->global) {
            return true;
        }
        if ($domain->workspace_id) {
            return (int) $domain->workspace_id === (int) $store->workspace_id;
        }

        $ownerId = $this->ownerId($store);
        return $ownerId && (int) $domain->user_id === (int) $ownerId;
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
