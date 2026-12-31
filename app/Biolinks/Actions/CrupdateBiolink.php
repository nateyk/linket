<?php

namespace App\Biolinks\Actions;

use App\Biolinks\Models\Biolink;
use App\Biolinks\Resources\BiolinkResource;
use App\Webhooks\Jobs\DispatchWebhooksForEvent;
use App\Links\Linkeable\CrupdateLinkeable;
use App\Models\User;
use App\Stores\Models\Store;
use App\Stores\Actions\StoreSlugPolicy;
use App\Stores\Actions\StoreDomainAccess;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use App\Webhooks\Models\Webhook;
use App\Stores\Actions\PublicSlugNamespace;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class CrupdateBiolink extends CrupdateLinkeable
{
    public function execute(
        array $specifiedData,
        Store|null $biolink = null,
    ): Store {
        if (!$biolink) {
            return $this->persist($specifiedData, null);
        }

        // Serialize updates to the same storefront, including the legacy API.
        return DB::transaction(function () use ($specifiedData, $biolink): Store {
            $locked = $biolink->newQuery()->whereKey($biolink->id)->lockForUpdate()->firstOrFail();
            Gate::authorize('update', $locked);
            return $this->persist($specifiedData, $locked);
        });
    }

    private function persist(array $specifiedData, ?Store $biolink): Store {
        $isCreating = is_null($biolink);

        $slugPolicy = app(StoreSlugPolicy::class);
        $freeStore = $biolink && $slugPolicy->isFreeStore($biolink);
        $specifiedData = $this->filterOutDataBasedOnUserPermissions(
            $specifiedData,
            allowStoreSlugEdit: $freeStore,
        );

        $inlineData = [
            ...$this->getUtmInlineData($specifiedData),
            ...$this->getExpirationAndPasswordInlineData($specifiedData),
            ...Arr::only($specifiedData, [
                'name',
                'back_half',
                'domain_id',
                'user_id',
                'workspace_id',
            ]),
        ];

        $biolink = $isCreating
            ? $this->createStore($inlineData)
            : $this->updateStore($biolink, $inlineData, $freeStore, $slugPolicy);

        $this->saveLinkeableRules($biolink, $specifiedData);
        $this->saveLinkeableTags($biolink, $specifiedData);
        $this->saveLinkeableTrackingPixels($biolink, $specifiedData);

        $this->saveQrCode($biolink, $specifiedData);

        // dispatch webhooks
        DispatchWebhooksForEvent::dispatch(
            eventType: $isCreating
                ? Webhook::EVENT_CREATED
                : Webhook::EVENT_UPDATED,
            userId: $biolink->user_id,
            payload: (new BiolinkResource($biolink))->toWebhookArray(),
        );

        Log::info($isCreating ? 'store.created' : 'store.updated', [
            'store_id' => $biolink->id,
            'workspace_id' => $biolink->workspace_id,
            'user_id' => $biolink->user_id,
        ]);

        return $biolink;
    }

    private function createStore(array $inlineData): Store
    {
        $creator = isset($inlineData['user_id'])
            ? User::query()->find($inlineData['user_id'])
            : Auth::user();

        return app(PublicSlugNamespace::class)->save(new Biolink([
            ...$inlineData,
            'user_id' => $inlineData['user_id'] ?? Auth::id(),
            'back_half' => $inlineData['back_half'] ?? $this->initialStoreSlug($creator),
            'builder_mode' => Biolink::BUILDER_MODE_CREATOR_PROFILE,
            'profile_config' => $this->initialProfileConfig($creator, $inlineData),
        ]), generatedSlug: !isset($inlineData['back_half']));
    }

    private function initialStoreSlug(?User $creator): string
    {
        if (Biolink::query()->where('user_id', $creator?->id ?? Auth::id())->exists()) {
            return Str::random(5);
        }

        $accountSlug = $creator?->username
            ?: $creator?->name
            ?: Str::before((string) $creator?->email, '@');

        return Str::slug($accountSlug) ?: Str::random(5);
    }

    private function initialProfileConfig(?User $creator, array $inlineData): array
    {
        return [
            'display_name' => $creator?->name ?: $creator?->username ?: $inlineData['name'],
            'profile_title' => '',
            'bio' => 'Welcome to my storefront — explore my work and find ways to connect.',
            'about_html' => '<p>Welcome to my storefront. I share my work, current projects, and ways to get in touch.</p>',
            'avatar_url' => $creator?->image ?: asset('images/linket-default-avatar-v1.svg'),
            'cover_url' => asset('images/linket-default-cover-v1.svg'),
            'available_for_work' => false,
            'allow_customer_messages' => true,
            'skills' => [],
            'follow_url' => null,
            'contact_url' => null,
            'social_links' => [],
        ];
    }

    private function updateStore(
        Store $biolink,
        array $inlineData,
        bool $freeStore,
        StoreSlugPolicy $slugPolicy,
    ): Store {
        $slugChanged = array_key_exists('back_half', $inlineData) && $inlineData['back_half'] !== $biolink->back_half;
        if ($freeStore && !Auth::user()?->hasPermission('admin')) {
            app(StoreDomainAccess::class)->validate($biolink, $inlineData, $slugChanged);
        }
        if ($slugChanged) {
            $slugPolicy->validateChange($biolink, $inlineData['back_half']);
            $inlineData['back_half_changed_at'] = now();
        }
        return app(PublicSlugNamespace::class)->save($biolink->fill($inlineData));
    }
}
