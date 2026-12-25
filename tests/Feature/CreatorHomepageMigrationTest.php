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

    public function test_missing_sections_are_left_unchanged(): void
    {
        $this->savePage(['custom' => true]);
        $this->runMigrations();
        $this->assertSame(['custom' => true], $this->readPage());
    }

    private function runMigrations(): void
    {
        foreach ([
            '2026_12_23_160000_refine_linket_homepage_visuals.php',
            '2026_12_25_081404_update_linket_homepage_storefront_showcase.php',
            '2026_12_25_085412_apply_linket_showcase_layout.php',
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
