<?php

namespace Common\Billing\Products;

use Common\Permissions\Traits\SyncsPermissions;
use App\Payments\Chapa\ProCheckoutPrices;
use Common\Billing\Gateways\Actions\SyncProductOnEnabledGateways;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use App\Payments\Models\PaymentTransaction;
use App\Payments\Models\PlanChangeAudit;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CrupdateProduct
{
    use SyncsPermissions;

    public function execute(
        array $data,
        Product|null $originalProduct = null,
        $syncProduct = true,
    ): Product {
        return DB::transaction(function () use (
            $data,
            $originalProduct,
            $syncProduct,
        ): Product {
            $product =
                $originalProduct?->load('prices') ?:
                app(Product::class)->newModelInstance([
                    'uuid' => Str::uuid(),
                ]);
            $before = $originalProduct ? $this->auditSnapshot($originalProduct) : null;
            $systemKey = $originalProduct?->system_key;

            if ($systemKey === 'free') {
                abort_if(array_key_exists('free', $data) && !$data['free'], 422, __('The Free tier must remain a free plan.'));
                abort_if(array_key_exists('is_default', $data) && !$data['is_default'], 422, __('The Free tier must remain the default plan.'));
            }
            if ($systemKey === 'pro') {
                abort_if(array_key_exists('free', $data) && $data['free'], 422, __('The Pro plan must remain a paid plan.'));
            }

            if (!$originalProduct && !Product::query()->where('system_key', 'free')->exists() && ($data['free'] ?? false)) {
                $systemKey = 'free';
            }
            if (!$originalProduct && !Product::query()->where('system_key', 'pro')->exists() && ($data['name'] ?? null) === 'Pro') {
                $systemKey = 'pro';
            }

            $benefits = array_replace(
                is_array($originalProduct?->storefront_benefits) ? $originalProduct->storefront_benefits : [],
                is_array($data['storefront_benefits'] ?? null) ? $data['storefront_benefits'] : [],
            );
            unset($benefits['free_verified_sales']);
            if (is_array($data['storefront_benefits'] ?? null)) {
                if (array_key_exists('max_storefronts', $data['storefront_benefits'])) {
                    // Updating the canonical field must not leave a stale
                    // alias which would override an intentional unlimited cap.
                    $benefits['max_stores'] = $benefits['max_storefronts'];
                }
                if (array_key_exists('commission_bps', $data['storefront_benefits']) && !array_key_exists('platform_fee_percent', $data['storefront_benefits'])) {
                    $benefits['platform_fee_percent'] = round(((int) $benefits['commission_bps']) / 100, 4);
                } elseif (array_key_exists('platform_fee_percent', $data['storefront_benefits']) && !array_key_exists('commission_bps', $data['storefront_benefits'])) {
                    $benefits['commission_bps'] = (int) round(((float) $benefits['platform_fee_percent']) * 100);
                }
            }

            $newData = [
                'name' => $data['name'],
                'description' => $data['description'] ?? null,
                'hidden' => $data['hidden'] ?? false,
                'free' => $systemKey === 'free' ? true : ($systemKey === 'pro' ? false : ($data['free'] ?? false)),
                'active' => $data['active'] ?? $originalProduct?->active ?? true,
                'is_default' => $systemKey === 'free' ? true : ($data['is_default'] ?? $originalProduct?->is_default ?? false),
                'recommended' => $data['recommended'] ?? false,
                'trial_period_days' => $data['trial_period_days'] ?? 0,
                'position' => $data['position'] ?? 0,
                'feature_list' => $data['feature_list'] ?? [],
                'storefront_benefits' => $benefits ?: null,
            ];

            $isDefault =
                $newData['is_default'] || ($originalProduct?->is_default ?? false);
            abort_if(
                $isDefault && !$newData['active'],
                422,
                __('The default plan cannot be disabled.'),
            );

            $product = $product->fill($newData);
            $product->system_key = $systemKey;
            $product->save();

            if (!empty($newData['is_default'])) {
                Product::where('id', '!=', $product->id)->update([
                    'is_default' => false,
                ]);
            }

            if (
                array_key_exists('permissions', $data) &&
                is_array($data['permissions'])
            ) {
                $this->syncPermissions($product, $data['permissions']);
            }

            $this->syncPrices($product, $data, $originalProduct);

            if (!$product->free && $syncProduct) {
                app(SyncProductOnEnabledGateways::class)->execute($product);
            }

            $after = $this->auditSnapshot($product->fresh('prices'));
            if ($before !== $after) {
                PlanChangeAudit::query()->create([
                    'product_id' => $product->id,
                    'product_name' => $product->name,
                    'actor_id' => request()->user()?->id,
                    'change_type' => $before === null ? 'created' : 'updated',
                    'before' => $before,
                    'after' => $after,
                ]);
            }

            return $product;
        });
    }


    private function syncPrices(Product $product, array $data, ?Product $originalProduct): void
    {
        $prices = Arr::get($data, 'prices') ?? [];
        $annualPriceId = $product->chapa_annual_price_id;
        $versionedProPriceId = null;
        $requestedAnnualId = isset($data['publish_annual_price_id']) ? (int) $data['publish_annual_price_id'] : null;
        $selectedAnnualId = null;
        abort_if($requestedAnnualId !== null && $product->system_key !== 'pro', 422,
            __('Only Pro can publish an annual checkout price.'));

        if (array_key_exists('prices', $data)) {
            $annualPriceId = $this->retainedAnnualPriceId($annualPriceId, $prices);
            $this->deleteUnusedPrices($originalProduct, $prices);
        }

        foreach ($prices as $payload) {
            [$price, $changed, $versioned] = $this->savePrice($product, $payload);
            if ($product->system_key !== 'pro') {
                continue;
            }
            $annualPriceId = $this->nextAnnualPriceId($annualPriceId, $payload, $price);
            if ($requestedAnnualId !== null && (int) ($payload['id'] ?? 0) === $requestedAnnualId) {
                abort_unless(ProCheckoutPrices::isAnnual($price), 422, __('Select a valid annual ETB price.'));
                $selectedAnnualId = $price->id;
            }
            // A replacement ETB monthly price added in the admin editor must
            // become current just like a versioned in-use price. Otherwise the
            // existing default remains published and checkout keeps charging
            // the old amount.
            if (($versioned || !isset($payload['id'])) && $this->isMonthlyEtb($price)) {
                $versionedProPriceId = $price->id;
            }
        }

        if ($product->system_key === 'pro') {
            abort_if($requestedAnnualId !== null && $selectedAnnualId === null, 422,
                __('Select an annual price from this plan.'));
            $this->publishProPrices($product, $selectedAnnualId ?? $annualPriceId, $versionedProPriceId);
        }
    }

    private function retainedAnnualPriceId(?int $annualPriceId, array $prices): ?int
    {
        return $annualPriceId && $this->containsPrice($prices, $annualPriceId)
            ? $annualPriceId : null;
    }

    private function containsPrice(array $prices, int $id): bool
    {
        return Arr::first($prices, fn ($payload) => (int) ($payload['id'] ?? 0) === $id) !== null;
    }

    private function deleteUnusedPrices(?Product $originalProduct, array $prices): void
    {
        $originalProduct?->prices->each(function (Price $price) use ($prices): void {
            if (!$this->containsPrice($prices, $price->id) && !$this->priceIsInUse($price)) {
                $price->delete();
            }
        });
    }

    private function priceIsInUse(Price $price): bool
    {
        return $price->subscriptions()->exists() || $this->hasPendingSubscriptionPaymentForPrice($price->id);
    }

    /** @return array{Price, bool, bool} Price, changed, versioned */
    private function savePrice(Product $product, array $payload): array
    {
        $values = Arr::only($payload, ['amount', 'interval_count', 'interval', 'currency']);

        if (!isset($payload['id'])) {
            $hasDefault = $product->prices()->where('default', true)->exists();
            return [$product->prices()->create([...$values, 'default' => !$hasDefault]), true, false];
        }

        $current = $product->prices()->findOrFail($payload['id']);
        $changed = $this->priceHasChanged($current, $values);
        if ($changed && $this->priceIsInUse($current)) {
            return [$this->versionPrice($product, $current, $values), true, true];
        }

        $current->update($values);
        return [$current, $changed, false];
    }

    private function priceHasChanged(Price $price, array $values): bool
    {
        return (float) $price->amount !== (float) $values['amount']
            || strtoupper((string) $price->currency) !== strtoupper($values['currency'])
            || $price->interval !== $values['interval']
            || (int) $price->interval_count !== (int) $values['interval_count'];
    }

    private function versionPrice(Product $product, Price $current, array $values): Price
    {
        $wasDefault = (bool) $current->default;
        if ($wasDefault) {
            $product->prices()->update(['default' => false]);
        }

        return $product->prices()->create([...$values, 'default' => $wasDefault]);
    }

    private function nextAnnualPriceId(?int $annualPriceId, array $payload, Price $price): ?int
    {
        if ($annualPriceId !== null && (int) ($payload['id'] ?? 0) === $annualPriceId) {
            return ProCheckoutPrices::isAnnual($price) ? $price->id : null;
        }

        return $annualPriceId;
    }

    private function isMonthlyEtb(Price $price): bool
    {
        return strtoupper((string) $price->currency) === 'ETB'
            && $price->interval === 'month' && $price->interval_count === 1;
    }

    private function publishProPrices(Product $product, ?int $annualPriceId, ?int $versionedProPriceId): void
    {
        $product->update(['chapa_annual_price_id' => $annualPriceId]);
        $monthly = $versionedProPriceId
            ? $product->prices()->find($versionedProPriceId)
            : ProCheckoutPrices::monthly($product);

        abort_unless($monthly, 422, __('Pro requires an ETB monthly price.'));
        $product->prices()->where('id', '!=', $monthly->id)->update(['default' => false]);
        $monthly->update(['default' => true]);
    }

    /** @return array<string, mixed> */
    private function auditSnapshot(Product $product): array
    {
        return [
            'name' => $product->name,
            'description' => $product->description,
            'free' => (bool) $product->free,
            'active' => (bool) $product->active,
            'hidden' => (bool) $product->hidden,
            'is_default' => (bool) $product->is_default,
            'recommended' => (bool) $product->recommended,
            'position' => (int) $product->position,
            'chapa_annual_price_id' => $product->chapa_annual_price_id,
            'feature_list' => $product->feature_list ?? [],
            'storefront_benefits' => $product->storefront_benefits ?? [],
            'prices' => $product->prices->map(fn (Price $price): array => [
                'id' => $price->id,
                'amount' => (string) $price->getRawOriginal('amount'),
                'currency' => $price->currency,
                'interval' => $price->interval,
                'interval_count' => $price->interval_count,
                'default' => (bool) $price->default,
            ])->all(),
        ];
    }

    private function hasPendingSubscriptionPaymentForPrice(int $priceId): bool
    {
        if (\Common\Billing\Subscription::query()
            ->where('gateway_status', 'pending')
            ->where(fn ($query) => $query->where('price_id', $priceId)->orWhere('pending_price_id', $priceId))
            ->exists()) {
            return true;
        }

        return PaymentTransaction::query()
            ->where('status', 'pending')
            ->whereIn('purpose', ['subscription', 'subscription_initial', 'subscription_renewal'])
            ->get(['id', 'verification_data'])
            ->contains(fn (PaymentTransaction $transaction): bool => (int) ($transaction->verification_data['price_id'] ?? 0) === $priceId);
    }
}
