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

        $this->assertStringContainsString('<title>Linket - Sell Digital Products &amp; Courses in Ethiopia</title>', $html);
        $this->assertStringNotContainsString('URL Shortener', $html);
        $this->assertStringContainsString('Sell digital products and online courses, list services, and manage your digital business in Ethiopia.', $html);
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
        $this->assertSame('Linket - Sell Digital Products & Courses in Ethiopia', trim($xpath->evaluate('string(/html/head/title)')));
        $this->assertSame(1, $xpath->query('//h1')->length);
        $this->assertSame(1, $xpath->query('/html/body/main//h1')->length);
        $this->assertSame(0, $xpath->query('/html/body/main//footer')->length);
        $this->assertSame('width=device-width, initial-scale=1', $xpath->evaluate('string(/html/head/meta[@name="viewport"]/@content)'));
        $this->assertSame('Build a storefront for your digital business', trim($xpath->evaluate('string(//h1)')));
        $description = $xpath->evaluate('string(/html/head/meta[@name="description"]/@content)');
        $this->assertStringContainsString('manage your digital business in Ethiopia.', $description);
        $this->assertSame($description, $xpath->evaluate('string(/html/head/meta[@property="og:description"]/@content)'));
        $this->assertSame($description, $xpath->evaluate('string(/html/head/meta[@name="twitter:description"]/@content)'));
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

    public function test_prerender_only_links_publishable_creator_stories(): void
    {
        $story = [
            'approved' => true,
            'creatorName' => 'Mela & Co',
            'image' => ['src' => '/preview.png'],
            'storefrontPath' => '/mela/shop-1',
            'quote' => ' <b>Great</b> ',
        ];
        $hidden = [
            ['approved' => 'true'] + $story,
            ['approved' => false] + $story,
            ['image' => []] + $story,
            ['creatorName' => '  '] + $story,
            ['storefrontPath' => '//example.org'] + $story,
            ['storefrontPath' => 'javascript:alert(1)'] + $story,
        ];
        $html = view('seo.landing-page.prerender', [
            'htmlBaseUri' => url('/'),
            'sections' => [
                ['name' => 'creator-stories', 'title' => 'Hidden stories', 'stories' => $hidden],
                ['name' => 'creator-stories', 'stories' => [$story]],
            ],
        ])->render();

        $this->assertStringNotContainsString('Hidden stories', $html);
        $this->assertStringContainsString('<h3>Mela &amp; Co</h3>', $html);
        $this->assertStringContainsString('“&lt;b&gt;Great&lt;/b&gt;”', $html);
        $this->assertStringContainsString('href="/mela/shop-1">View storefront', $html);
        $this->assertStringContainsString('href="/pricing">Pricing', $html);
    }

    public function test_prerender_shows_only_public_plan_summaries_and_links_to_pricing(): void
    {
        settings()->set('billing.currency_symbol', 'Br');
        settings()->set('billing.currency_symbol_position', 'after');
        $html = view('seo.landing-page.prerender', [
            'htmlBaseUri' => url('/'),
            'sections' => [['name' => 'pricing']],
            'products' => ['data' => [
                [
                    'name' => 'Pro',
                    'description' => 'Courses & downloads',
                    'prices' => [
                        ['amount' => 150, 'interval' => 'month', 'interval_count' => 1],
                        ['amount' => 1200, 'interval' => 'month', 'interval_count' => 12, 'currency' => 'etb'],
                    ],
                    'pricing_features' => ['Analytics', 'Legacy commission'],
                ],
                ['name' => 'Upcoming'],
                ['name' => 'Internal plan', 'hidden' => true],
            ]],
        ])->render();

        $this->assertStringContainsString('href="#pricing-section">Pricing', $html);
        $this->assertStringContainsString('id="pricing-section"', $html);
        $this->assertStringContainsString('<h3>Pro</h3>', $html);
        $this->assertStringContainsString('Courses &amp; downloads', $html);
        $this->assertStringContainsString('100.00 Br / month', $html);
        $this->assertStringContainsString('Billed annually', $html);
        $this->assertStringContainsString('Price unavailable', $html);
        $this->assertStringContainsString('Analytics', $html);
        $this->assertStringNotContainsString('Legacy commission', $html);
        $this->assertStringNotContainsString('Internal plan', $html);
    }

    public function test_public_footer_links_and_duplicate_section_anchors(): void
    {
        settings()->set('billing.enabled', true);
        settings()->set('menus', [[
            'id' => 'legal',
            'positions' => ['footer-secondary'],
            'items' => [
                ['action' => '/join', 'label' => 'Join', 'subscriptionStatus' => 'unsubscribed', 'settings' => ['billing.enabled' => true]],
                ['action' => '/members', 'label' => 'Members', 'subscriptionStatus' => 'subscribed'],
                ['action' => '/disabled', 'label' => 'Disabled', 'settings' => ['billing.enabled' => false]],
                ['action' => '/privacy', 'label' => 'Privacy'],
                ['action' => '/internal', 'label' => 'Private', 'roles' => ['admin']],
                ['action' => 'javascript:alert(1)', 'label' => 'Unsafe'],
            ],
        ]]);

        $html = view('seo.landing-page.prerender', [
            'htmlBaseUri' => url('/'),
            'sections' => [
                ['name' => 'faq', 'title' => 'Café FAQ'],
                ['name' => 'faq', 'title' => 'Cafe FAQ'],
                ['name' => 'footer'],
            ],
        ])->render();

        $this->assertStringContainsString('href="/join"', $html);
        $this->assertStringNotContainsString('href="/members"', $html);
        $this->assertStringNotContainsString('href="/disabled"', $html);
        $this->assertStringContainsString('id="cafe-faq"', $html);
        $this->assertStringContainsString('id="cafe-faq-2"', $html);
        $this->assertStringContainsString('href="/privacy">Privacy', $html);
        $this->assertStringNotContainsString('href="/internal"', $html);
        $this->assertStringNotContainsString('href="javascript:', $html);
    }

    public function test_pricing_heading_is_available_without_javascript(): void
    {
        $this->withoutVite();
        $url = app(\App\Core\Seo\CanonicalUrl::class)->platform('pricing');
        foreach (['Mozilla/5.0', 'Googlebot'] as $agent) {
            $this->get($url, ['User-Agent' => $agent])
                ->assertOk()
                ->assertSee('<h1>Choose the right plan for you</h1>', false)
                ->assertSee($url);
        }
    }

    public function test_guest_navigation_and_currency_use_landing_configuration(): void
    {
        settings()->set('billing.currency_symbol', 'Birr');
        settings()->set('billing.currency_symbol_position', 'before');
        $html = view('seo.landing-page.content', [
            'sections' => [
                ['name' => 'features-grid', 'presentation' => 'catalog', 'title' => 'Our catalog', 'description' => 'Courses'],
                ['name' => 'pricing'],
                ['name' => 'footer'],
            ],
            'guideLinks' => [['href' => '/features/courses', 'label' => 'Course guide']],
            'products' => ['data' => [['name' => 'Pro', 'prices' => [['currency' => 'etb', 'amount' => 1250]]]]],
        ])->render();

        $this->assertStringContainsString('href="/features/downloads">Digital Downloads', $html);
        $this->assertStringContainsString('href="/features/courses">Online Courses', $html);
        $this->assertStringNotContainsString('href="/features/courses">Course guide', $html);
        $this->assertStringNotContainsString('aria-label="Creator guides"', $html);
        $this->assertStringNotContainsString('href="/features/about-linket">About Linket</a>', $html);
        $this->assertStringContainsString('Birr 1,250.00 / month', $html);
    }
}
