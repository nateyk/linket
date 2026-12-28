<?php

namespace Tests\Feature;

use Tests\TestCase;

class LandingNavigationSeoTest extends TestCase
{
    public function test_initial_navigation_links_to_portal(): void
    {
        $html = view('seo.landing-page.content', ['sections' => []])->render();
        $document = new \DOMDocument();
        $document->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET);
        $xpath = new \DOMXPath($document);
        $this->assertGreaterThan(0, $xpath->query('//nav//a[@href="/myportal"]')->length);
    }

    public function test_footer_omits_generic_social_homepages_and_keeps_profiles(): void
    {
        settings()->set('menus', [[
            'id' => 'social', 'positions' => ['footer-secondary'], 'items' => [
                ['action' => 'https://facebook.com', 'label' => 'Generic Facebook'],
                ['action' => 'https://www.instagram.com/?lang=en', 'label' => 'Generic Instagram'],
                ['action' => 'https://x.com/linket', 'label' => 'Owned profile'],
                ['action' => '/contact', 'label' => 'Contact'],
            ],
        ]]);
        $html = view('seo.landing-page.footer')->render();
        $this->assertStringNotContainsString('Generic Facebook', $html);
        $this->assertStringNotContainsString('Generic Instagram', $html);
        $this->assertStringContainsString('/features/about-linket', $html);
        $this->assertStringContainsString('https://x.com/linket', $html);
        $this->assertStringContainsString('/contact', $html);
    }
}
