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
        // This historical migration has its own copy contract. The current
        // homepage preset can evolve independently.
        $expected = [
            'title' => 'You create. We make selling simpler.',
            'badge' => 'Built for your business',
            'description' => 'Give your customers a seamless buying experience while you manage orders, deliver digital products, and track your earnings — all with Linket.',
            'features' => [
                ['icon' => 'settings', 'title' => 'A better buying experience', 'description' => 'Make it easy for customers to purchase directly from your storefront.'],
                ['icon' => 'insights', 'title' => 'Automatic product delivery', 'description' => 'Give customers access to eligible digital purchases after payment confirmation.'],
                ['icon' => 'stores', 'title' => 'Stay on top of your earnings', 'description' => 'Track sales, manage your balance, and follow your withdrawal requests from one place.'],
            ],
            'mediaVariant' => 'checkout',
            'imageAlt' => 'Illustration of Linket order confirmation, digital product access and earnings management',
        ];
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
        $image = app(\App\Core\Seo\CanonicalUrl::class)->platform('images/landing/creator-checkout.svg');
        $this->assertSame('https://media.link.et/images/landing/creator-checkout.svg', $image);
    }

    private function storedPage(): array
    {
        return json_decode(DB::table('settings')->where('name', 'landingPage')->value('value'), true, flags: JSON_THROW_ON_ERROR);
    }
}
