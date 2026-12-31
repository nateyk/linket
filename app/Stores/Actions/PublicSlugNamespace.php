<?php

namespace App\Stores\Actions;

use App\Links\Models\Linkeable;
use App\Stores\Models\Store;
use Common\Domains\CustomDomain;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;

/**
 * Share the public path namespace across all short-link, folder and storefront
 * writers. Alias reservation and the corresponding slug change commit together.
 */
final class PublicSlugNamespace
{
    public function save(Linkeable $model, bool $generatedSlug = false): Linkeable
    {
        if ($model->exists && !$model->isDirty(['back_half', 'domain_id'])) {
            $model->save();
            return $model;
        }

        try {
            return DB::transaction(fn () => $this->saveLocked($model));
        } catch (ReservedPublicSlug $exception) {
            if (!$generatedSlug || $model->exists) {
                throw $exception;
            }
            // Automatically generated signup URLs have a random fallback.
            $model->back_half = Str::random(5);
            return DB::transaction(fn () => $this->saveLocked($model));
        }
    }

    public function restore(Linkeable $model): Linkeable
    {
        return DB::transaction(function () use ($model) {
            $fresh = $model->newQuery()->withTrashed()->whereKey($model->getKey())->lockForUpdate()->firstOrFail();
            $this->lockSlugs(null, (string) $fresh->back_half);
            $this->checkReservation($fresh);
            $fresh->restore();
            return $fresh;
        });
    }

    private function saveLocked(Linkeable $model): Linkeable
    {
        $model = $this->freshLockedModel($model);
        $oldSlug = $model->getOriginal('back_half');
        $oldDomain = $model->getOriginal('domain_id');
        $newSlug = (string) $model->back_half;
        $this->lockSlugs($oldSlug, $newSlug);
        $this->checkReservation($model);

        $changed = $model instanceof Store && $model->exists && $oldSlug !== $newSlug;
        if ($changed) {
            $this->reserveOldSlug($model, (string) $oldSlug, $oldDomain);
        }

        if (!$model->save()) {
            throw new RuntimeException('Unable to save public URL.');
        }
        return $model;
    }

    private function freshLockedModel(Linkeable $model): Linkeable
    {
        if (!$model->exists) {
            return $model;
        }

        $fresh = $model->newQuery()->whereKey($model->getKey())->lockForUpdate()->firstOrFail();
        // Dirty values are already mutator/cast serialized (including hashed passwords).
        $fresh->setRawAttributes(array_merge($fresh->getAttributes(), $model->getDirty()));

        return $fresh;
    }

    private function lockSlugs(?string $old, string $new): void
    {
        $slugs = array_unique(array_filter([$old, $new], fn ($slug) => $slug !== null && $slug !== ''));
        sort($slugs, SORT_STRING);
        foreach ($slugs as $slug) {
            DB::table('public_slug_locks')->insertOrIgnore(['back_half' => $slug]);
            DB::table('public_slug_locks')->where('back_half', $slug)->lockForUpdate()->first();
        }
    }

    /** @return int[] Actual namespaces served by the existing domain policy. */
    public function domainScopes(Linkeable $model, ?int $domainId): array
    {
        if ($domainId !== null) {
            return [$domainId];
        }
        if (!$model->user_id) {
            return [0];
        }

        $connected = CustomDomain::forUser((int) $model->user_id)
            ->select('custom_domains.id')
            ->distinct()
            ->pluck('custom_domains.id')
            ->map(fn ($id) => (int) $id)
            ->all();

        return [0, ...$connected];
    }

    private function checkReservation(Linkeable $model): void
    {
        $active = DB::table('storefront_url_aliases')
            ->where('back_half', $model->back_half)
            ->where('expires_at', '>', now())
            ->lockForUpdate()
            ->get();
        if ($active->isEmpty()) {
            return;
        }

        $scopes = $this->domainScopes($model, $model->domain_id);
        foreach ($active as $alias) {
            if (in_array((int) $alias->domain_id, $scopes, true)) {
                $this->assertClaimAllowed($model, $alias);
            }
        }
    }

    private function assertClaimAllowed(Linkeable $model, object $alias): void
    {
        if ($model instanceof Store && (int) $model->id === (int) $alias->store_id) {
            // A paid creator can reclaim their own old URL before expiry.
            DB::table('storefront_url_aliases')->where('id', $alias->id)->delete();
            return;
        }

        throw ReservedPublicSlug::withMessages([
            'back_half' => __('This URL is temporarily reserved by another storefront.'),
        ]);
    }

    private function reserveOldSlug(Store $store, string $slug, ?int $domainId): void
    {
        if ($slug === '') {
            return;
        }
        foreach ($this->domainScopes($store, $domainId) as $scope) {
            $this->reserve($store, $slug, $scope);
        }
    }

    private function reserve(Store $store, string $slug, int $scope): void
    {
        $key = ['domain_id' => $scope, 'back_half' => $slug];
        // An active reservation must never be overwritten by another owner.
        $active = DB::table('storefront_url_aliases')->where($key)
            ->where('expires_at', '>', now())->lockForUpdate()->first();
        if ($active) {
            return;
        }

        DB::table('storefront_url_aliases')->updateOrInsert($key, [
            'store_id' => $store->id,
            'expires_at' => now()->addDays(30),
        ]);
    }
}
