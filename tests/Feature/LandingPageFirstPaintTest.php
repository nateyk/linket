<?php

namespace Tests\Feature;

use DOMDocument;
use DOMXPath;
use Tests\TestCase;

class LandingPageFirstPaintTest extends TestCase
{
    public function test_guest_first_paint_preserves_configured_copy_sections_and_native_navigation(): void
    {
        $this->withoutVite();
        $preset = json_decode(file_get_contents(resource_path('defaults/creator-homepage.json')), true, flags: JSON_THROW_ON_ERROR);
        $preset['sections'][0]['title'] = 'A creator title from settings';
        $preset['sections'][0]['description'] = 'Custom hero description';
        $preset['sections'][0]['buttons'][0]['label'] = 'Join our store';
        $preset['sections'][1]['title'] = 'Custom journey title';
        $preset['sections'][1]['features'][0]['description'] = 'Custom first step';
        $preset['sections'][2]['image'] = ['src' => '/custom-creator-image.webp', 'width' => 800, 'height' => 400];
        settings()->set('homepage.type', 'landingPage');
        settings()->set('landingPage', $preset);

        $html = $this->get('/', ['User-Agent' => 'Mozilla/5.0 Chrome/149.0.0.0'])
            ->assertOk()->getContent();

        $doc = new DOMDocument();
        $doc->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET);
        $xpath = new DOMXPath($doc);
        $preview = '//*[@data-home-preview]';

        // This is the real first paint, not SEO-only bot markup or a second H1.
        $this->assertSame(1, $xpath->query($preview)->length);
        $this->assertSame(1, $xpath->query('//h1')->length);
        $this->assertSame('A creator title from settings', trim($xpath->evaluate("string($preview//h1)")));
        $this->assertStringContainsString('Custom hero description', $xpath->evaluate("string($preview)"));
        $this->assertStringContainsString('Custom journey title', $xpath->evaluate("string($preview)"));
        $this->assertStringContainsString('Custom first step', $xpath->evaluate("string($preview)"));

        $this->assertSame(0, $xpath->query('//*[@id="root"]/*')->length);
        $this->assertSame(1, $xpath->query("$preview//header[@data-slot='public-header']")->length);
        $this->assertGreaterThan(0, $xpath->query("$preview//header//a[@href='/login']")->length);
        $this->assertGreaterThan(0, $xpath->query("$preview//header//a[@href='/pricing']")->length);
        $this->assertSame(0, $xpath->query("$preview//header//a[@href='/myportal']")->length);
        $this->assertSame(1, $xpath->query("$preview//*[@id='from-your-first-idea-to-your-first-sale']")->length);
        $this->assertSame(1, $xpath->query("$preview//img[contains(@src,'custom-creator-image.webp') and @width='800' and @height='400']")->length);
        $this->assertGreaterThan(0, $xpath->query("$preview//a[@href='/register' and normalize-space(.)='Join our store']")->length);
    }
}
