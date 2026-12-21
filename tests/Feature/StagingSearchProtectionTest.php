<?php

namespace Tests\Feature;

use Common\Core\AppUrl;
use Tests\TestCase;

class StagingSearchProtectionTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_staging_disallows_crawling_without_advertising_a_sitemap(): void
    {
        $this->setPlatformOrigin('https://linket.agrigebeya.com');

        $this->get('https://linket.agrigebeya.com/robots.txt')
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee('Disallow: /', false)
            ->assertDontSee('Sitemap:', false);
    }

    public function test_staging_suppresses_platform_legacy_and_custom_domain_sitemaps(): void
    {
        $this->setPlatformOrigin('https://linket.agrigebeya.com');

        foreach ([
            'https://linket.agrigebeya.com/sitemap.xml',
            'https://linket.agrigebeya.com/sitemap-static-urls-sitemap.xml',
            'https://linket.agrigebeya.com/storage/sitemaps/sitemap-index.xml',
            'https://creator.example.test/sitemap.xml',
        ] as $url) {
            $this->get($url)->assertNotFound()->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        }
    }

    public function test_staging_html_has_a_noindex_header_and_meta_without_changing_canonical(): void
    {
        $this->setPlatformOrigin('https://linket.agrigebeya.com');

        $this->get('https://linket.agrigebeya.com/features/about-linket')
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee('<meta name="robots" content="noindex, nofollow"', false)
            ->assertSee('https://linket.agrigebeya.com/features/about-linket', false);
    }

    public function test_production_policy_is_unchanged_even_for_a_staging_host_header(): void
    {
        $this->setPlatformOrigin('https://link.et');

        $this->get('https://link.et/robots.txt')
            ->assertOk()
            ->assertHeaderMissing('X-Robots-Tag')
            ->assertSee('Sitemap: https://link.et/sitemap.xml', false);
        $this->get('https://link.et/features/about-linket')
            ->assertOk()
            ->assertHeaderMissing('X-Robots-Tag')
            ->assertDontSee('<meta name="robots" content="noindex, nofollow" data-keep="true">', false);
        $this->get('https://linket.agrigebeya.com/up')
            ->assertOk()
            ->assertHeaderMissing('X-Robots-Tag');
    }

    private function setPlatformOrigin(string $url): void
    {
        app(AppUrl::class)->originalAppUrl = $url;
        config(['app.url' => $url]);
    }
}
