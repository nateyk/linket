<?php

namespace Tests\Feature;

use Tests\TestCase;

class LandingPageSeoTest extends TestCase
{
    public function test_homepage_metadata_describes_creators_and_uses_the_configured_share_image(): void
    {
        settings()->set('branding.site_name', 'Linket');
        settings()->set('branding.social_image', 'storage/branding-images/share.png');

        $html = view('seo.landing-page.seo-tags')->render();

        $this->assertStringContainsString('<title>Linket - Sell Digital Products in Ethiopia</title>', $html);
        $this->assertStringNotContainsString('URL Shortener', $html);
        $this->assertStringContainsString('Sell digital products in Ethiopia with Linket.', $html);
        $this->assertStringContainsString('property="og:image"', $html);
        $this->assertStringNotContainsString('og:image:width', $html);
        $this->assertStringContainsString(asset('storage/branding-images/share.png'), $html);
        $this->assertStringContainsString('name="twitter:card" content="summary_large_image"', $html);
        $this->assertStringContainsString('name="twitter:description"', $html);
    }

    public function test_missing_share_image_uses_the_official_public_cover(): void
    {
        settings()->set('branding.social_image', null);

        $html = view('seo.landing-page.seo-tags')->render();
        $root = rtrim(app(\App\Core\Seo\CanonicalUrl::class)->platform(), '/').'/';
        $image = $root.'images/linket-share.png';

        $this->assertSame([1200, 630], array_slice(getimagesize(public_path('images/linket-share.png')), 0, 2));
        $this->assertStringContainsString('property="og:image" content="'.$image.'"', $html);
        $this->assertStringContainsString('name="twitter:image" content="'.$image.'"', $html);
        $this->assertStringContainsString('property="og:image:width" content="1200"', $html);
        $this->assertStringContainsString('property="og:image:height" content="630"', $html);
        $this->assertStringContainsString('property="og:image:alt" content="Linket wordmark and blue app icon"', $html);
    }

    public function test_homepage_schema_links_the_website_to_its_publisher_and_escapes_branding(): void
    {
        $brand = 'Linket </script><script>alert(1)</script>';
        settings()->set('branding.site_name', $brand);
        $html = view('seo.landing-page.seo-tags')->render();
        $platform = app(\App\Core\Seo\CanonicalUrl::class)->platform();
        $root = rtrim($platform, '/').'/';

        $this->assertStringNotContainsString($brand, $html);
        $this->assertSame(1, preg_match('~<script type="application/ld\+json">(.*?)</script>~s', $html, $matches));
        $schema = json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR);
        [$organization, $website] = $schema['@graph'];
        $this->assertSame('Organization', $organization['@type']);
        $this->assertSame($brand, $organization['name']);
        $this->assertSame($root.'#organization', $organization['@id']);
        $this->assertSame($root.'images/linket-icon.png', $organization['logo']);
        $this->assertFileExists(public_path('images/linket-icon.png'));
        $this->assertSame('WebSite', $website['@type']);
        $this->assertSame($root.'#website', $website['@id']);
        $this->assertSame($platform, $website['url']);
        $this->assertSame($organization['@id'], $website['publisher']['@id']);
    }

    public function test_prerender_uses_the_same_resolved_sections_as_the_client(): void
    {
        settings()->set('landingPage', ['sections' => [[
            'name' => 'hero-simple-centered',
            'title' => 'Stale settings title',
            'description' => 'Stale settings description',
        ]]]);

        $html = view('seo.landing-page.prerender', [
            'htmlBaseUri' => url('/'),
            'sections' => [[
                'name' => 'hero-simple-centered',
                'title' => 'Resolved creator headline',
                'description' => 'Resolved creator description',
                'buttons' => [['label' => 'Start creating', 'action' => '/register']],
            ]],
        ])->render();

        $this->assertStringContainsString('<h1>Resolved creator headline</h1>', $html);
        $this->assertStringContainsString('Resolved creator description', $html);
        $this->assertStringContainsString('href="/register"', $html);
        $this->assertStringNotContainsString('Stale settings title', $html);
    }

    public function test_prerender_escapes_section_content(): void
    {
        settings()->set('landingPage', null);

        $html = view('seo.landing-page.prerender', [
            'htmlBaseUri' => url('/'),
            'sections' => [[
                'name' => 'hero-simple-centered',
                'title' => '<script>alert(1)</script>',
                'description' => 'Safe & sound',
            ]],
        ])->render();

        $this->assertStringContainsString('&lt;script&gt;alert(1)&lt;/script&gt;', $html);
        $this->assertStringContainsString('Safe &amp; sound', $html);
        $this->assertStringNotContainsString('<script>alert(1)</script>', $html);
    }

    public function test_stock_homepage_metadata_and_prerender_headline_align(): void
    {
        settings()->set('branding.site_name', 'Linket');
        $preset = json_decode(file_get_contents(resource_path('defaults/creator-homepage.json')), true, flags: JSON_THROW_ON_ERROR);

        $html = view('seo.landing-page.prerender', [
            'htmlBaseUri' => url('/'),
            'sections' => $preset['sections'],
        ])->render();

        $document = new \DOMDocument();
        $this->assertTrue($document->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET));
        $xpath = new \DOMXPath($document);
        $this->assertSame('Linket - Sell Digital Products in Ethiopia', trim($xpath->evaluate('string(/html/head/title)')));
        $this->assertSame(1, $xpath->query('//h1')->length);
        $this->assertSame('Sell digital products in Ethiopia', trim($xpath->evaluate('string(//h1)')));
        $this->assertStringContainsString('Sell digital products in Ethiopia with Linket.', $xpath->evaluate('string(/html/head/meta[@name="description"]/@content)'));
        $this->assertSame(app(\App\Core\Seo\CanonicalUrl::class)->platform(), $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
    }

    public function test_prerender_renders_resolved_faq_content_and_escapes_answers(): void
    {
        settings()->set('landingPage', ['sections' => [[
            'name' => 'faq',
            'title' => 'Stale FAQ title',
            'questions' => [['question' => 'Stale question', 'answer' => 'Stale answer']],
        ]]]);

        $html = view('seo.landing-page.prerender', [
            'htmlBaseUri' => url('/'),
            'sections' => [[
                'name' => 'faq',
                'title' => 'Creator questions',
                'badge' => 'Help',
                'description' => 'Learn about selling.',
                'questions' => [
                    ['question' => 'Can I sell ebooks?', 'answer' => 'Yes & more.'],
                    ['question' => 'Is this safe?', 'answer' => '<script>alert(1)</script>'],
                ],
            ], [
                'name' => 'faq',
                'questions' => [],
            ]],
        ])->render();

        $this->assertStringContainsString('<h2>Creator questions</h2>', $html);
        $this->assertStringContainsString('<span>Help</span>', $html);
        $this->assertStringContainsString('<p>Learn about selling.</p>', $html);
        $this->assertStringContainsString('<h3>Can I sell ebooks?</h3>', $html);
        $this->assertStringContainsString('<p>Yes &amp; more.</p>', $html);
        $this->assertStringContainsString('&lt;script&gt;alert(1)&lt;/script&gt;', $html);
        $this->assertStringNotContainsString('<script>alert(1)</script>', $html);
        $this->assertStringNotContainsString('Stale FAQ title', $html);
        $this->assertStringNotContainsString('Stale question', $html);
    }
}
