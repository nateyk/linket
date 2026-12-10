<?php

namespace Tests\Feature;

use App\Demo\Console\SeedDemoData;
use App\Payments\Chapa\ProCheckoutPrices;
use Common\Billing\Models\Product;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class DemoSubscriptionPricingTest extends TestCase
{
    use DatabaseTransactions;

    public function test_demo_pro_seeding_publishes_both_prices_and_one_storefront(): void
    {
        // Isolate the Pro seed path without running the destructive demo reset
        // or changing existing price records. The transaction rolls back.
        Product::query()->where('system_key', 'pro')->update([
            'system_key' => null,
            'name' => 'Existing Pro fixture',
        ]);

        foreach ([
            'links.create',
            'qr_codes.create',
            'custom_pages.create',
            'folders.create',
            'link_overlays.create',
            'tracking_pixels.create',
        ] as $permission) {
            Permission::query()->firstOrCreate(['name' => $permission]);
        }

        $seeder = new class extends SeedDemoData
        {
            public function seedProPlan(): void
            {
                $this->generateProPlan();
            }
        };
        $seeder->seedProPlan();

        $plan = Product::query()->where('system_key', 'pro')->sole();
        $monthly = ProCheckoutPrices::monthly($plan);
        $annual = ProCheckoutPrices::annual($plan);

        $this->assertCount(2, $plan->prices);
        $this->assertNotNull($monthly);
        $this->assertNotNull($annual);
        $this->assertEquals(299, $monthly->amount);
        $this->assertEquals(2699, $annual->amount);
        $this->assertSame('ETB', $monthly->currency);
        $this->assertSame('ETB', $annual->currency);
        $this->assertSame('month', $monthly->interval);
        $this->assertSame('year', $annual->interval);
        $this->assertEquals($annual->id, $plan->chapa_annual_price_id);
        $this->assertContains('One storefront', $plan->feature_list);
        $this->assertSame(1, $plan->storefront_benefits['max_storefronts']);
        $this->assertSame(21474836480, $plan->storefront_benefits['max_upload_bytes']);
    }
}
