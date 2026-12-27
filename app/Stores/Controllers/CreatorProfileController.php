<?php

namespace App\Stores\Controllers;

use App\Biolinks\Actions\ConvertBiolinkToCreatorProfile;
use App\Biolinks\Actions\SanitizeCreatorAbout;
use App\Stores\Models\Store;
use App\Biolinks\Requests\UpdateCreatorProfileRequest;
use App\Stores\Resources\StoreResource;
use App\Storefront\DigitalProductVisibility;
use App\Storefront\Models\DigitalProduct;
use Dedoc\Scramble\Attributes\Group;
use Illuminate\Routing\Controller;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

#[Group('Stores', weight: 4)]
class CreatorProfileController extends Controller
{
    /**
     * Update store creator profile.
     *
     * @operationId updateStoreCreatorProfile
     */
    public function update($id, UpdateCreatorProfileRequest $request): StoreResource
    {
        $storeId = $request->route('store') ?? $id;
        $store = $storeId instanceof Store ? $storeId : Store::query()->findOrFail($storeId);
        Gate::authorize('update', $store);

        abort_unless($store->isCreatorProfile(), 422, __('Upgrade this page to a creator profile before editing it.'));

        $validated = $request->validated() + Arr::only($store->profile_config ?? [], [
            'allow_customer_messages',
        ]);
        $validated['about_html'] = $request->exists('about_html')
            ? app(SanitizeCreatorAbout::class)->execute($validated['about_html'] ?? null)
            : ($store->profile_config['about_html'] ?? '');
        $featuredProductIds = $validated['featured_product_ids'];
        // Placement policy matches the product form (DigitalProductVisibility::sync):
        // same workspace + owned by you. Draft/rejected products may be staged
        // here; the public storefront only renders approved, downloadable
        // products, so they stay invisible until approved.
        $featuredProducts = DigitalProduct::query()
            ->where('workspace_id', $store->workspace_id)
            ->where('user_id', $request->user()->id)
            ->whereIn('id', $featuredProductIds)
            ->get();

        abort_if($featuredProducts->count() !== count($featuredProductIds), 422, __('Every featured product must belong to this workspace and be owned by you.'));

        DB::transaction(function () use ($store, $validated, $featuredProductIds): void {
            $store->update([
                'profile_config' => [
                    ...Arr::except($validated, ['featured_product_ids']),
                    'source_widget_ids' => $store->creatorProfileSourceWidgetIds(),
                ],
            ]);

            app(DigitalProductVisibility::class)->syncForBiolink($store, $featuredProductIds);
        });

        return new StoreResource($store->fresh()->loadContent());
    }

    /**
     * Convert store to creator profile.
     *
     * @operationId convertStoreToCreatorProfile
     */
    public function convert($id): StoreResource
    {
        // handle both store and biolink param names
        $storeId = request()->route('store') ?? $id;
        $store = $storeId instanceof Store ? $storeId : Store::query()->findOrFail($storeId);
        Gate::authorize('update', $store);

        $store = app(ConvertBiolinkToCreatorProfile::class)->execute($store);

        return new StoreResource($store->fresh()->loadContent());
    }
}
