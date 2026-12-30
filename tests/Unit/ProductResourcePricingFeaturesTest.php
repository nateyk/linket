<?php

namespace Tests\Unit;

use App\Entitlements\Entitlements;
use Common\Billing\Models\Product;
use Common\Billing\Products\ProductResource;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ProductResourcePricingFeaturesTest extends TestCase
{
    public function test_combined_published_product_cap_is_described_as_one_limit(): void
    {
        $plan = new Product();
        $plan->forceFill([
            'name' => 'Free',
            'free' => true,
            'storefront_benefits' => [
                'max_products' => 5,
                'max_free_products' => 5,
                'max_paid_products' => 5,
                'max_private_storage_bytes' => 1073741824,
                'max_storefronts' => 1,
            ],
        ]);

        $features = (new ProductResource($plan))->resolve()['pricing_features'];

        $this->assertContains('Up to 5 published digital products, free or paid.', $features);
        $this->assertNotContains('5 free products', $features);
        $this->assertNotContains('5 paid products', $features);
    }

    public function test_legacy_split_product_limits_remain_supported(): void
    {
        $plan = new Product();
        $plan->forceFill([
            'name' => 'Legacy',
            'free' => true,
            'storefront_benefits' => [
                'max_free_products' => 2,
                'max_paid_products' => 3,
            ],
        ]);

        $features = (new ProductResource($plan))->resolve()['pricing_features'];

        $this->assertContains('2 free products', $features);
        $this->assertContains('3 paid products', $features);
    }

    #[DataProvider('storefrontCaps')]
    public function test_plan_storefront_caps_are_canonical_and_do_not_change_commission(
        ?string $systemKey,
        bool $free,
        array $storedBenefits,
        ?int $expected,
    ): void {
        $plan = new Product();
        $plan->forceFill([
            'system_key' => $systemKey,
            'free' => $free,
            'storefront_benefits' => [
                'commission_bps' => 375,
                'platform_fee_percent' => 3.75,
                ...$storedBenefits,
            ],
        ]);

        $benefits = app(Entitlements::class)->benefitsFor($plan);

        $this->assertSame($expected, $benefits['max_storefronts']);
        $this->assertSame($expected, $benefits['max_stores']);
        $this->assertSame(375, $benefits['commission_bps']);
        $this->assertSame(3.75, $benefits['platform_fee_percent']);
        $this->assertSame($storedBenefits, array_diff_key(
            $plan->storefront_benefits,
            array_flip(['commission_bps', 'platform_fee_percent']),
        ));
    }

    public static function storefrontCaps(): array
    {
        return [
            'free missing cap' => ['free', true, [], 1],
            'free null cap' => ['free', true, ['max_storefronts' => null], 1],
            'free legacy alias never overrides enforcement' => ['free', true, ['max_stores' => 5], 1],
            'canonical pro missing cap' => ['pro', false, [], 1],
            'canonical pro null caps' => ['pro', false, ['max_storefronts' => null, 'max_stores' => null], 1],
            'canonical pro preserves explicit finite cap' => ['pro', false, ['max_storefronts' => 4], 4],
            'canonical pro preserves zero cap' => ['pro', false, ['max_storefronts' => 0], 0],
            'canonical alias conflict' => ['pro', false, ['max_storefronts' => 3, 'max_stores' => 2], 3],
            'legacy alias only' => ['pro', false, ['max_stores' => 5], 5],
            'legacy alias fallback for null canonical key' => ['pro', false, ['max_storefronts' => null, 'max_stores' => 5], 5],
            'custom paid unlimited' => [null, false, ['max_storefronts' => null, 'max_stores' => null], null],
            'custom paid missing cap' => [null, false, [], null],
            'custom paid finite cap' => [null, false, ['max_storefronts' => 8], 8],
        ];
    }

    public function test_free_pricing_does_not_advertise_unlimited_storefronts_for_legacy_null_cap(): void
    {
        $plan = new Product();
        $plan->forceFill([
            'name' => 'Free',
            'free' => true,
            'storefront_benefits' => ['max_storefronts' => null],
        ]);

        $resource = (new ProductResource($plan))->resolve();

        $this->assertSame(1, $resource['storefront_benefits']['max_storefronts']);
        $this->assertContains('1 storefront', $resource['pricing_features']);
        $this->assertNotContains('Unlimited storefronts', $resource['pricing_features']);
    }
}
