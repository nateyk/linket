<?php

namespace Tests\Feature;

use Tests\TestCase;

class CatalogMetadataTest extends TestCase
{
    public function test_course_metadata_uses_assigned_store_domain_and_stable_product_path(): void
    {
        $html = view('seo.digital-product.seo-tags', ['data' => [
            'biolink' => [
                'name' => 'Creator',
                'back_half' => 'creator',
                'domain_id' => 8,
                'domain' => ['id' => 8, 'host' => 'https://creator.example.test'],
            ],
            'product' => [
                'id' => 42,
                'title' => 'Course & guide',
                'type' => 'course',
                'price_cents' => 1500,
                'currency' => 'ETB',
            ],
        ]])->render();

        $canonical = 'https://creator.example.test/creator/products/42';
        $this->assertStringContainsString('rel="canonical" href="'.$canonical.'"', $html);
        $this->assertStringContainsString('property="og:url" content="'.$canonical.'"', $html);
        $this->assertStringContainsString('<title>Course &amp; guide - Creator</title>', $html);
        $this->assertStringContainsString('name="description" content="Course &amp; guide - Creator"', $html);
        $this->assertSame(1, substr_count($html, 'name="twitter:card"'));
    }

    public function test_service_metadata_uses_configured_store_origin_without_tab_query(): void
    {
        settings()->set('custom_domains.default_host', 'https://stores.example.test/');
        $html = view('seo.service-page.seo-tags', ['data' => [
            'store' => [
                'name' => 'Creator',
                'back_half' => 'creator',
                'domain_id' => null,
            ],
            'service' => [
                'title' => 'Design service',
                'slug' => 'design-service',
            ],
            'back_url' => 'https://alias.example.test/creator?section=services',
        ]])->render();

        $canonical = 'https://stores.example.test/creator/services/design-service';
        $this->assertStringContainsString('rel="canonical" href="'.$canonical.'"', $html);
        $this->assertStringContainsString('property="og:url" content="'.$canonical.'"', $html);
        $this->assertStringNotContainsString('alias.example.test', $html);
        $this->assertStringNotContainsString('section=services', $html);
        $this->assertStringContainsString('name="description" content="Design service - Creator"', $html);
    }

    public function test_purchasable_products_publish_the_actual_price_and_currency(): void
    {
        foreach ([0 => '0.00', 12550 => '125.50'] as $cents => $price) {
            $schema = $this->productSchema([
                'price_cents' => $cents,
                'currency' => 'etb',
                'can_buy' => true,
            ]);

            $this->assertSame('Offer', $schema['offers']['@type']);
            $this->assertSame($price, $schema['offers']['price']);
            $this->assertSame('ETB', $schema['offers']['priceCurrency']);
            $this->assertSame('https://schema.org/InStock', $schema['offers']['availability']);
            $this->assertSame($schema['url'], $schema['offers']['url']);
        }
    }

    public function test_unavailable_products_do_not_advertise_a_purchasable_offer(): void
    {
        foreach ([
            ['can_buy' => false, 'checkout_blocker' => 'checkout_unavailable'],
            [],
        ] as $availability) {
            $schema = $this->productSchema([
                'price_cents' => 1500,
                'currency' => 'ETB',
                ...$availability,
            ]);

            $this->assertSame('Product', $schema['@type']);
            $this->assertArrayNotHasKey('offers', $schema);
        }
    }

    private function productSchema(array $product): array
    {
        $html = view('seo.digital-product.seo-tags', ['data' => [
            'biolink' => [
                'name' => 'Creator',
                'back_half' => 'creator',
                'domain_id' => null,
            ],
            'product' => [
                'id' => 42,
                'title' => 'Digital guide',
                ...$product,
            ],
        ]])->render();

        $this->assertSame(1, preg_match('~<script type="application/ld\+json">\s*(.*?)\s*</script>~s', $html, $matches));

        return json_decode($matches[1], true, 512, JSON_THROW_ON_ERROR);
    }
}
