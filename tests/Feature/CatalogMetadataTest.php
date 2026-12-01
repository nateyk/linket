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
        $this->assertStringContainsString('<title>Course &amp; guide</title>', $html);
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
}
