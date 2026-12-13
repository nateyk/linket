<?php

namespace Tests\\Unit;

use Common\\Billing\\Models\\Product;
use Common\\Billing\\Products\\ProductResource;
use Tests\\TestCase;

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
}
