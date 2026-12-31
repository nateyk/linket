<?php

namespace App\Biolinks\Requests;

use App\Links\Linkeable\CrupdateLinkeableRequest;
use App\Stores\Models\Store;
use Common\Workspaces\ActiveWorkspace;
use Dedoc\Scramble\Attributes\SchemaName;
use Illuminate\Validation\Rule;

#[SchemaName('CrupdateBiolinkBody')]
class CrupdateBiolinkRequest extends CrupdateLinkeableRequest
{
    public function rules(): array
    {
        $routeId = $this->route('store') ?? $this->route('biolink') ?? $this->route('id') ?? $this->route('biolinkId');
        $ignoreId = $routeId instanceof Store ? $routeId->id : (filter_var($routeId, FILTER_VALIDATE_INT) ?: null);
        $store = !$this->isCreating() && $ignoreId ? Store::query()->find($ignoreId) : null;
        $domainId = $this->has('domain_id') ? $this->input('domain_id') : $store?->domain_id;
        // Preserve existing legacy URLs (including older short slugs) on unrelated saves.
        $unchangedSlug = $store && $this->input('back_half') === $store->back_half
            && (int) $domainId === (int) $store->domain_id;
        return [
            'name' => [
                Rule::when($this->isCreating(), 'required'),
                'min:3',
                'max:100',
                Rule::unique((new Store())->getTable())
                    ->where('workspace_id', ActiveWorkspace::get()->id)
                    ->ignore($ignoreId),
            ],

            'domain_id' => 'nullable|integer',
            'back_half' => $unchangedSlug ? ['exclude'] : $this->getBackHalfRule(
                isCreating: $this->isCreating(),
                domainId: is_numeric($domainId) ? (int) $domainId : null,
                ignoreBiolinkId: $ignoreId,
            ),

            ...$this->getQrCodeRules(),
            ...$this->getTrackingRules(),
            ...$this->getRetargetingRules(),
            ...$this->getExpirationAndPasswordRules(),
            ...$this->getTagsRules(),
        ];
    }
}
