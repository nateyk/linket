<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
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

        $page['sections'][0]['title'] = 'Sell digital products in Ethiopia';
        $page['sections'][0]['description'] = 'Create your storefront for ebooks, digital downloads, courses and services. Share your link and manage your creator business without coding.';
        $this->assertSame($page, $this->storedPage());

        $migration->up();
        $migration->down();
        $this->assertSame($page, $this->storedPage());
    }

    public function test_digital_business_copy_updates_stock_text_and_refreshes_cached_settings(): void
    {
        $page = ['sections' => [
            [
                'name' => 'hero-split-with-screenshot',
                'title' => 'Sell digital products in Ethiopia',
                'description' => 'Write your own story.',
                'image' => ['src' => '/uploads/custom-cover.png'],
                'buttons' => [
                    ['label' => 'Create your free storefront', 'action' => '/start'],
                    ['label' => 'See how it works', 'action' => '#from-your-first-idea-to-your-first-sale'],
                ],
            ],
            [
                'name' => 'features-grid',
                'title' => 'Everything you need to create and grow',
                'features' => [
                    ['title' => 'Short links and QR codes', 'description' => 'Share products and content across online and offline channels.'],
                    ['title' => 'My custom feature', 'description' => 'My custom description'],
                ],
            ],
            ['name' => 'custom-section', 'title' => 'Sell digital products in Ethiopia'],
        ]];
        settings()->save(['landingPage' => $page]);
        settings()->loadSettings();
        $this->assertTrue(Cache::has('settings.public'));

        $migration = require database_path('migrations/2026_12_02_120000_update_stock_digital_business_homepage_copy.php');
        $migration->up();

        $page['sections'][0]['title'] = 'Build a storefront for your digital business';
        $page['sections'][0]['buttons'][0]['label'] = 'Create your storefront';
        $page['sections'][1]['title'] = 'Run your storefront from one dashboard';
        $page['sections'][1]['features'][0] = [
            'title' => 'Storefront sharing',
            'description' => 'Use shareable links and QR codes to bring people to your storefront and products.',
        ];
        $this->assertSame($page, $this->storedPage());
        $this->assertFalse(Cache::has('settings.public'));
        settings()->loadSettings();
        $this->assertSame($page['sections'], settings('landingPage.sections'));

        $migration->up();
        $migration->down();
        $this->assertSame($page, $this->storedPage());
    }

    private function storedPage(): array
    {
        return json_decode(DB::table('settings')->where('name', 'landingPage')->value('value'), true, flags: JSON_THROW_ON_ERROR);
    }
}
