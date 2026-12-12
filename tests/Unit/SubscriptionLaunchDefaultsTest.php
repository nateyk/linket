<?php

namespace Tests\Unit;

use Tests\TestCase;

class SubscriptionLaunchDefaultsTest extends TestCase
{
    public function test_demo_pro_has_monthly_and_annual_etb_prices(): void
    {
        $prices = config('storefront.demo_pro_prices');

        $this->assertSame([
            ['amount' => 299, 'currency' => 'ETB', 'interval' => 'month', 'interval_count' => 1],
            ['amount' => 2699, 'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1],
        ], $prices);
        $this->assertSame(889, $prices[0]['amount'] * 12 - $prices[1]['amount']);
    }

    public function test_launch_defaults_keep_one_store_and_finite_storage(): void
    {
        $this->assertSame(1073741824, config('store.default_benefits.max_private_storage_bytes'));

        foreach (['default_benefits', 'demo_benefits.free'] as $key) {
            $free = config("storefront.$key");
            $this->assertSame(5, $free['max_products']);
            $this->assertSame(2, $free['max_courses']);
            $this->assertSame(1073741824, $free['max_upload_bytes']);
            $this->assertSame(1073741824, $free['max_course_storage_bytes']);
            $this->assertSame(1073741824, $free['max_private_storage_bytes']);
            $this->assertSame(1, $free['max_storefronts']);
            $this->assertSame(1, $free['max_stores']);
        }

        $pro = config('storefront.demo_benefits.pro');
        $this->assertNull($pro['max_products']);
        $this->assertNull($pro['max_courses']);
        $this->assertSame(21474836480, $pro['max_upload_bytes']);
        $this->assertSame(21474836480, $pro['max_course_storage_bytes']);
        $this->assertSame(21474836480, $pro['max_private_storage_bytes']);
        $this->assertSame(1, $pro['max_storefronts']);
        $this->assertSame(1, $pro['max_stores']);
        $this->assertSame(1, $pro['max_workspaces']);
    }
}
