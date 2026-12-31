<?php

namespace App\Stores\Actions;

use App\Stores\Models\Store;
use Common\Domains\CustomDomain;
use Common\Workspaces\Models\Workspace;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

final class StoreDomainAccess
{
    /**
     * Free suffix customization must not grant additional custom-domain access.
     * Preserve an existing permitted domain, including legacy null/default IDs.
     */
    public function validate(Store $store, array $data, bool $slugChanged): void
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

}
