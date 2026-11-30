<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use App\Core\Seo\StaticPublicMetadata;
use Common\Core\AppUrl;
use Tests\TestCase;

class StaticPublicMetadataTest extends TestCase
{
    public function test_public_static_pages_have_one_consistent_head_on_browser_and_crawler_requests(): void
    {
        settings()->set('branding.site_name', 'Linket & Co');
        $urls = app(CanonicalUrl::class);

        foreach (['pricing' => 'Pricing', 'contact' => 'Contact us'] as $path => $title) {
            foreach (['Mozilla/5.0', 'Googlebot'] as $agent) {
                $html = $this->withHeader('User-Agent', $agent)
                    ->get('/'.$path.'?utm_source=campaign')
                    ->assertOk()->assertHeaderMissing('X-Robots-Tag')->getContent();
                $document = new \DOMDocument();
                $this->assertTrue($document->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET));
                $xpath = new \DOMXPath($document);
                $this->assertSame(1, $xpath->query('/html/head/title')->length);
                $this->assertSame($title.' - Linket & Co', trim($xpath->evaluate('string(/html/head/title)')));
                $this->assertSame(1, $xpath->query('/html/head/link[@rel="canonical"]')->length);
                $this->assertSame($urls->platform($path), $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
                $this->assertSame($urls->platform($path), $xpath->evaluate('string(/html/head/meta[@property="og:url"]/@content)'));
                $this->assertSame($title.' - Linket & Co', $xpath->evaluate('string(/html/head/meta[@name="twitter:title"]/@content)'));
                $this->assertSame(1, $xpath->query('/html/head/meta[@name="description"]')->length);
            }
        }
    }

    public function test_static_metadata_for_navigation_has_only_public_paths_and_uses_original_host(): void
    {
        app(AppUrl::class)->originalAppUrl = 'https://linket.example.test';
        config(['app.url' => 'https://alias.example.test']);

        $metadata = app(StaticPublicMetadata::class);
        $tags = $metadata->all();
        $this->assertSame(['pricing', 'contact'], array_keys($tags));
        foreach ($tags as $path => $html) {
            $this->assertSame($metadata->render($path), $html);
            $this->assertStringContainsString('rel="canonical" href="https://linket.example.test/'.$path.'"', $html);
            $this->assertStringNotContainsString('alias.example.test', $html);
        }
        foreach (['login', 'register', 'billing', 'dashboard', 'checkout'] as $path) {
            $this->assertNull($metadata->render($path));
        }
    }
}
