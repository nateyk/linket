<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class LegacyHomepagePaymentCopyTest extends TestCase
{
    use DatabaseTransactions;

    public function test_saved_legacy_payment_copy_is_replaced_without_resetting_other_sections(): void
    {
        $hero = ['name' => 'hero-simple-centered', 'title' => 'Custom hero', 'image' => ['src' => '/custom.png']];
        $payment = [
            'name' => 'feature-with-screenshot',
            'title' => 'Your sales. Your customers. Your money.',
            'badge' => 'Payments built for Ethiopian creators',
            'description' => 'Customers pay your approved receiving account directly. Linket uses Verify.et to check eligible payments before paid digital products become available. Linket does not hold your funds.',
            'features' => [['title' => 'Direct payments', 'description' => 'Old instructions']],
            'image' => ['src' => 'images/landing/creator-checkout.svg', 'width' => 1280, 'height' => 880],
            'forceDarkMode' => true,
            'alignLeft' => true,
        ];
        $custom = ['name' => 'feature-with-screenshot', 'title' => 'Custom section', 'description' => 'My own wording'];
        settings()->save(['landingPage' => ['sections' => [$hero, $payment, $custom]]]);

        $migration = require database_path('migrations/2026_12_07_180000_replace_legacy_homepage_payment_copy.php');
        $migration->up();
        $page = $this->storedPage();
        $preset = json_decode(file_get_contents(resource_path('defaults/creator-homepage.json')), true);
        $expected = collect($preset['sections'])->firstWhere('mediaVariant', 'checkout');
        $actual = $page['sections'][1];

        $this->assertSame($hero, $page['sections'][0]);
        $this->assertSame($custom, $page['sections'][2]);
        foreach (['title', 'badge', 'description', 'features', 'mediaVariant', 'imageAlt'] as $key) {
            $this->assertSame($expected[$key], $actual[$key]);
        }
        $this->assertSame($payment['image'], $actual['image']);
        $this->assertTrue($actual['forceDarkMode']);
        $this->assertTrue($actual['alignLeft']);
        $this->assertStringNotContainsString('Verify.et', json_encode($actual));
        $this->assertStringNotContainsString('Chapa', json_encode($actual));
        $migration->up();
        $this->assertSame($page, $this->storedPage());
    }

    public function test_custom_payment_media_is_preserved(): void
    {
        $section = [
            'name' => 'feature-with-screenshot',
            'title' => 'Your sales. Your customers. Your money.',
            'description' => 'Legacy Verify.et payment information',
            'image' => ['src' => '/uploads/custom-checkout.png'],
            'imageAlt' => 'My uploaded checkout',
        ];
        settings()->save(['landingPage' => ['sections' => [$section]]]);
        $migration = require database_path('migrations/2026_12_07_180000_replace_legacy_homepage_payment_copy.php');
        $migration->up();
        $actual = $this->storedPage()['sections'][0];

        $this->assertSame($section['image'], $actual['image']);
        $this->assertSame($section['imageAlt'], $actual['imageAlt']);
        $this->assertStringContainsString('Linket', $actual['description']);
        $this->assertStringNotContainsString('Chapa', json_encode($actual));
    }

    public function test_checkout_artwork_has_no_legacy_direct_payment_claims(): void
    {
        $svg = file_get_contents(public_path('images/landing/creator-checkout.svg'));
        $this->assertStringContainsString('Linket', $svg);
        $this->assertStringNotContainsString('Chapa', $svg);
        $this->assertStringContainsString('Earnings overview', $svg);
        $this->assertStringContainsString('Not a live transaction', $svg);
        $this->assertStringNotContainsString('Pay directly to the creator', $svg);
        $this->assertStringNotContainsString('Verify.et', $svg);
    }

    private function storedPage(): array
    {
        return json_decode(DB::table('settings')->where('name', 'landingPage')->value('value'), true, flags: JSON_THROW_ON_ERROR);
    }
}
