<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class HomepageSeoCopyUpgradeTest extends TestCase
{
    use DatabaseTransactions;

    public function test_stock_copy_upgrades_without_overwriting_media_or_custom_sections(): void
    {
        $stock = [
            'name' => 'hero-split-with-screenshot',
            'presentation' => 'creator',
            'title' => 'Create your storefront. Sell what you make.',
            'description' => 'Give your ebooks, digital downloads, courses, and services one home. Share your link and manage your creator business without coding.',
            'image' => ['src' => '/uploads/custom.png'],
            'deviceMockup' => true,
            'buttons' => [['action' => '/register']],
        ];
        $customTitle = array_replace($stock, ['title' => 'Custom title']);
        $customDescription = array_replace($stock, ['description' => 'Custom description']);
        $page = ['sections' => [$stock, $customTitle, $customDescription, ['name' => 'faq']]];
        settings()->save(['landingPage' => $page]);

        $migration = require database_path('migrations/2026_12_01_150000_update_stock_homepage_seo_copy.php');
        $migration->up();

        $preset = json_decode(file_get_contents(resource_path('defaults/creator-homepage.json')), true);
        $page['sections'][0]['title'] = $preset['sections'][0]['title'];
        $page['sections'][0]['description'] = $preset['sections'][0]['description'];
        $this->assertSame('Sell digital products in Ethiopia', $page['sections'][0]['title']);
        $this->assertSame($page, $this->storedPage());

        $migration->up();
        $migration->down();
        $this->assertSame($page, $this->storedPage());
    }

    private function storedPage(): array
    {
        return json_decode(DB::table('settings')->where('name', 'landingPage')->value('value'), true, flags: JSON_THROW_ON_ERROR);
    }
}
