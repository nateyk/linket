<?php

namespace App\Entitlements;

use App\Models\User;
use Common\Billing\Models\Product;

final class Entitlements
{
    public function planFor(User $creator): ?Product
    {
        return $creator->getSubscriptionProduct();
    }

    public function benefitsFor(Product $plan): array
    {
        $configured = $plan->storefront_benefits;
        if (is_string($configured)) {
            $configured = json_decode($configured, true);
        }
        if (is_array($configured) && !empty($configured)) {
            return $this->normalizePlanBenefits($plan, $configured);
        }

        $defaultPlan = Product::where('is_default', true)
            ->where('id', '!=', $plan->id)
            ->first();
        if ($defaultPlan) {
            $defaultBenefits = $defaultPlan->storefront_benefits;
            if (is_string($defaultBenefits)) {
                $defaultBenefits = json_decode($defaultBenefits, true);
            }
            if (is_array($defaultBenefits) && !empty($defaultBenefits)) {
                return $this->normalizePlanBenefits($plan, $defaultBenefits, inherited: true);
            }
        }

        return $this->normalizePlanBenefits($plan, config('store.default_benefits', config('storefront.default_benefits', [])), inherited: true);
    }

    /**
     * The launch tiers have one storefront by default. Older canonical Pro
     * records can have a missing/null cap from before storefront quotas were
     * stored explicitly. Retain an explicit finite Pro allowance and preserve
     * unlimited semantics for noncanonical paid plans.
     */
    private function normalizePlanBenefits(Product $plan, array $configured, bool $inherited = false): array
    {
        $benefits = self::normalize($configured);
        if ($plan->free || $plan->system_key === 'free') {
            // Free has always been enforced at one storefront by both create routes.
            $benefits['max_storefronts'] = 1;
        } elseif ($plan->system_key === 'pro' && ($inherited || $benefits['max_storefronts'] === null)) {
            $benefits['max_storefronts'] = (int) config('store.demo_benefits.pro.max_storefronts', 1);
        }
        $benefits['max_stores'] = $benefits['max_storefronts'];

        return $benefits;
    }

    public function limit(User $creator, string $key): ?int
    {
        $plan = $this->planFor($creator);
        $benefits = $plan
            ? $this->benefitsFor($plan)
            : self::normalize(config('store.default_benefits', config('storefront.default_benefits', [])));

        return $benefits[$key] ?? null;
    }

    public function enabled(User $creator, string $key): bool
    {
        $plan = $this->planFor($creator);
        $benefits = $plan
            ? $this->benefitsFor($plan)
            : self::normalize(config('store.default_benefits', config('storefront.default_benefits', [])));

        return (bool) ($benefits[$key] ?? false);
    }

    public function feeBps(User $creator): int
    {
        $plan = $this->planFor($creator);
        $benefits = $plan
            ? $this->benefitsFor($plan)
            : self::normalize(config('store.default_benefits', config('storefront.default_benefits', [])));

        return (int) ($benefits['commission_bps'] ?? 0);
    }

    public static function formatBytes(int $bytes): string
    {
        $gb = 1073741824;
        $mb = 1048576;

        return $bytes >= $gb
            ? rtrim(rtrim(number_format($bytes / $gb, 1), '0'), '.') . ' GB'
            : rtrim(rtrim(number_format($bytes / $mb, 1), '0'), '.') . ' MB';
    }

    public static function normalize(array $raw): array
    {
        $commissionBps = $raw['commission_bps'] ?? (int) round(($raw['platform_fee_percent'] ?? 0) * 100);

        // max_storefronts is the current write key. A finite legacy alias
        // remains a fallback for old records; both read keys must agree.
        $maxStorefronts = $raw['max_storefronts'] ?? $raw['max_stores'] ?? null;
        $maxStorefronts = $maxStorefronts === null ? null : (int) $maxStorefronts;

        return [
            'platform_fee_percent' => (float) ($raw['platform_fee_percent'] ?? round($commissionBps / 100, 4)),
            'commission_bps' => (int) $commissionBps,
            'max_products' => $raw['max_products'] ?? null,
            'max_free_products' => array_key_exists('max_free_products', $raw) ? $raw['max_free_products'] : ($raw['max_products'] ?? null),
            'max_paid_products' => array_key_exists('max_paid_products', $raw) ? $raw['max_paid_products'] : ($raw['max_products'] ?? null),
            'max_courses' => array_key_exists('max_courses', $raw) ? $raw['max_courses'] : ($raw['max_products'] ?? null),
            'max_upload_bytes' => $raw['max_upload_bytes'] ?? null,
            'max_course_storage_bytes' => $raw['max_course_storage_bytes'] ?? $raw['max_upload_bytes'] ?? null,
            'max_private_storage_bytes' => array_key_exists('max_private_storage_bytes', $raw)
                ? $raw['max_private_storage_bytes']
                : ($raw['max_upload_bytes'] ?? null),
            'max_storefronts' => $maxStorefronts,
            'max_stores' => $maxStorefronts,
            'max_workspaces' => $raw['max_workspaces'] ?? null,
            'course_creation_enabled' => $raw['course_creation_enabled'] ?? true,
            'course_video_upload_enabled' => $raw['course_video_upload_enabled'] ?? true,
            'tracking_pixels_enabled' => (bool) ($raw['tracking_pixels_enabled'] ?? false),
            'advanced_analytics_enabled' => (bool) ($raw['advanced_analytics_enabled'] ?? false),
        ];
    }
}
