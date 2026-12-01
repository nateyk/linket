<?php

namespace Tests\Feature;

use Common\Core\AppUrl;
use Common\Pages\CustomPage;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class CustomPageMetadataTest extends TestCase
{
    use DatabaseTransactions;

    public function test_slug_and_numeric_alias_share_public_metadata(): void
    {
        settings()->set('branding.site_name', 'Linket');
        $page = CustomPage::query()->create([
            'title' => 'Privacy & terms',
            'slug' => 'seo-privacy-test',
            'type' => 'default',
            'body' => '<p>Privacy &amp; safety <strong>details</strong>.</p>',
        ]);

        $canonical = app(\App\Core\Seo\CanonicalUrl::class)->platform('pages/'.$page->slug);

        foreach ([
            '/pages/'.$page->slug.'?utm_source=campaign',
            '/pages/'.$page->id,
            '/pages/'.$page->slug.'?_escaped_fragment_=',
        ] as $path) {
            $html = $this->get($path)->assertOk()->getContent();
            $document = new \DOMDocument();
            $this->assertTrue($document->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET));
            $xpath = new \DOMXPath($document);
            $this->assertSame(1, $xpath->query('/html/head/title')->length);
            $this->assertSame('Privacy & terms - Linket', trim($xpath->evaluate('string(/html/head/title)')));
            $this->assertSame(1, $xpath->query('/html/head/link[@rel="canonical"]')->length);
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/meta[@property="og:url"]/@content)'));
            $this->assertSame('Privacy & safety details.', $xpath->evaluate('string(/html/head/meta[@name="description"]/@content)'));
            $this->assertSame('Privacy & terms - Linket', $xpath->evaluate('string(/html/head/meta[@name="twitter:title"]/@content)'));
            $this->assertSame(1, $xpath->query('/html/head/meta[@name="twitter:card"]')->length);
        }
    }

    public function test_empty_body_metadata_uses_stable_platform_origin(): void
    {
        app(AppUrl::class)->originalAppUrl = 'https://linket.example.test';
        config(['app.url' => 'https://alias.example.test']);
        settings()->set('branding.site_name', 'Linket');

        $html = view('seo.custom-page.seo-tags', ['data' => [
            'id' => 42,
            'title' => 'Terms & conditions',
            'slug' => 'terms',
            'body' => '<p> </p>',
        ]])->render();

        $this->assertStringContainsString('rel="canonical" href="https://linket.example.test/pages/terms"', $html);
        $this->assertStringContainsString('name="description" content="Terms &amp; conditions - Linket"', $html);
        $this->assertStringNotContainsString('alias.example.test', $html);
    }
}
