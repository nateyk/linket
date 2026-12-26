<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CreatorHomepageMigrationTest extends TestCase
{
    use DatabaseTransactions;

    public function test_stock_sections_are_updated_once_and_custom_content_is_preserved(): void
    {
        $page = ['sections' => [
            [
                'name' => 'hero-split-with-screenshot',
                'presentation' => 'creator',
                'title' => 'Build a storefront for your digital business',
                'description' => 'Sell digital products, teach online courses, and offer services from your own storefront. Set up your shop without code and share it wherever your customers are.',
            ],
            [
                'name' => 'feature-with-screenshot',
                'presentation' => 'creator',
                'mediaVariant' => 'browser',
                'title' => 'Give your business a home online',
                'features' => [['title' => 'Make it look like you', 'icon' => 'brand']],
            ],
            [
                'name' => 'features-grid',
                'presentation' => 'catalog',
                'features' => [
                    ['title' => 'Ebooks and guides', 'icon' => 'stores'],
                    ['title' => 'Services', 'icon' => 'custom', 'image' => ['src' => '/custom.svg']],
                ],
            ],
            ['name' => 'custom', 'title' => 'Keep this'],
        ]];
        $this->savePage($page);
        $this->runMigrations();
        $updated = $this->readPage();

        $this->assertTrue($updated['sections'][0]['showStorefrontPreview']);
        $this->assertTrue($updated['sections'][0]['showcaseLayout']);
        $this->assertSame('Your storefront, built to sell', $updated['sections'][0]['title']);
        $this->assertSame('Sell digital products, teach courses, and offer services from your own storefront.', $updated['sections'][0]['description']);
        $this->assertTrue($updated['sections'][1]['centeredLayout']);
        $this->assertSame('palette', $updated['sections'][1]['features'][0]['icon']);
        $this->assertSame('ebook', $updated['sections'][2]['features'][0]['icon']);
        $this->assertSame('linket-category-ebooks.svg', $updated['sections'][2]['features'][0]['image']['src']);
        $this->assertSame('custom', $updated['sections'][2]['features'][1]['icon']);
        $this->assertSame('/custom.svg', $updated['sections'][2]['features'][1]['image']['src']);
        $this->assertSame($page['sections'][3], $updated['sections'][3]);

        $this->runMigrations();
        $this->assertSame($updated, $this->readPage());
    }

    public function test_explicit_layout_choices_and_custom_copy_are_preserved(): void
    {
        $page = ['sections' => [
            [
                'name' => 'hero-split-with-screenshot',
                'presentation' => 'creator',
                'title' => 'Build a storefront for your digital business',
                'description' => 'Custom copy',
                'showStorefrontPreview' => true,
                'showcaseLayout' => false,
            ],
            [
                'name' => 'feature-with-screenshot',
                'presentation' => 'creator',
                'mediaVariant' => 'browser',
                'title' => 'Give your business a home online',
                'centeredLayout' => false,
            ],
        ]];
        $this->savePage($page);
        $this->runMigrations();
        $this->assertSame($page, $this->readPage());
    }

    public function test_legacy_stock_creator_hero_is_upgraded_to_showcase_layout(): void
    {
        $page = ['sections' => [[
            'name' => 'hero-split-with-screenshot',
            'presentation' => 'creator',
            'title' => 'One link. Your entire creator business.',
            'description' => 'Bring your content, digital products, services, and audience together in one beautiful storefront.',
        ]]];
        $this->savePage($page);

        $this->runMigrations();
        $updated = $this->readPage();

        $this->assertTrue($updated['sections'][0]['showStorefrontPreview']);
        $this->assertTrue($updated['sections'][0]['showcaseLayout']);
        $this->assertSame('Your storefront, built to sell', $updated['sections'][0]['title']);
        $this->assertSame('Sell digital products, teach courses, and offer services from your own storefront.', $updated['sections'][0]['description']);
        $this->assertSame('Built for Ethiopia', $updated['sections'][0]['badge']);

        $this->runMigrations();
        $this->assertSame($updated, $this->readPage());
    }

    public function test_missing_sections_are_left_unchanged(): void
    {
        $this->savePage(['custom' => true]);
        $this->runMigrations();
        $this->assertSame(['custom' => true], $this->readPage());
    }

    public function test_storefront_screenshot_is_added_to_stock_hero_without_overwriting_custom_images(): void
    {
        $hero = [
            'name' => 'hero-split-with-screenshot',
            'presentation' => 'creator',
            'title' => 'Your storefront, built to sell',
            'showStorefrontPreview' => true,
            'showcaseLayout' => true,
        ];
        $this->savePage(['sections' => [$hero]]);
        $this->runMigrations();
        $updated = $this->readPage();
        $this->assertSame('/linket-mela-storefront.png', $updated['sections'][0]['showcaseImage']['src']);
        $this->runMigrations();
        $this->assertSame($updated, $this->readPage());

        $hero['showcaseImage'] = ['src' => '/uploads/custom.png'];
        $hero['imageAlt'] = 'Custom storefront';
        $custom = ['sections' => [$hero]];
        $this->savePage($custom);
        $this->runMigrations();
        $this->assertSame($custom, $this->readPage());
    }

    public function test_stock_creator_journey_uses_the_same_replaceable_storefront_screenshot(): void
    {
        $this->savePage(['sections' => [[
            'name' => 'features-grid',
            'presentation' => 'journey',
            'title' => 'From your first idea to your first sale',
            'features' => array_map(
                fn (string $src): array => ['image' => ['src' => $src]],
                [
                    'images/landing/creator-storefront.svg',
                    'images/landing/creator-hero.svg',
                    'images/landing/creator-checkout.svg',
                ],
            ),
        ]]]);

        $this->runMigrations();
        $updated = $this->readPage();
        foreach ($updated['sections'][0]['features'] as $feature) {
            $this->assertSame('/linket-mela-storefront.png', $feature['image']['src']);
        }

        $this->runMigrations();
        $this->assertSame($updated, $this->readPage());
    }

    private function runMigrations(): void
    {
        foreach ([
            '2026_12_23_160000_refine_linket_homepage_visuals.php',
            '2026_12_25_081404_update_linket_homepage_storefront_showcase.php',
            '2026_12_25_085412_apply_linket_showcase_layout.php',
            '2026_12_26_100000_upgrade_legacy_creator_showcase_hero.php',
            '2026_12_26_110000_add_creator_hero_screenshot.php',
            '2026_12_26_120000_use_storefront_screenshot_for_creator_journey.php',
        ] as $file) {
            $migration = require database_path('migrations/'.$file);
            $migration->up();
        }
    }

    private function savePage(array $page): void
    {
        DB::table('settings')->updateOrInsert(['name' => 'landingPage'], ['value' => json_encode($page, JSON_THROW_ON_ERROR)]);
    }

    private function readPage(): array
    {
        $value = DB::table('settings')->where('name', 'landingPage')->value('value');

        return json_decode($value, true, flags: JSON_THROW_ON_ERROR);
    }
}
