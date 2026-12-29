<?php

namespace Tests\Feature;

use Tests\TestCase;

class LandingNavigationSeoTest extends TestCase
{
    public function test_initial_navigation_omits_legacy_portal_and_keeps_public_links(): void
    {
        $html = view('seo.landing-page.content', ['sections' => []])->render();
        $document = new \DOMDocument();
        $document->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET);
        $xpath = new \DOMXPath($document);
        $this->assertSame(0, $xpath->query('//nav//a[@href="/myportal"]')->length);
        $this->assertGreaterThan(0, $xpath->query('//nav//a[@href="/pricing"]')->length);
        $this->assertGreaterThan(0, $xpath->query('//nav//a[@href="/contact"]')->length);
    }

    public function test_footer_omits_generic_social_homepages_and_legacy_portal_but_keeps_profiles_and_recovery(): void
    {
        settings()->set('menus', [[
            'id' => 'social', 'positions' => ['footer-secondary'], 'items' => [
                ['action' => 'https://facebook.com', 'label' => 'Generic Facebook'],
                ['action' => 'https://www.instagram.com/?lang=en', 'label' => 'Generic Instagram'],
                ['action' => 'https://x.com/linket', 'label' => 'Owned profile'],
                ['action' => '/contact', 'label' => 'Contact'],
                ['action' => '/myportal', 'label' => 'My Portal'],
                ['action' => url('/my-portal'), 'label' => 'Legacy portal'],
                ['action' => '/myportal?recovery=1', 'label' => 'Purchase recovery'],
                ['action' => '/account/purchases', 'label' => 'Purchases'],
            ],
        ]]);
        $html = view('seo.landing-page.footer')->render();
        $this->assertStringNotContainsString('Generic Facebook', $html);
        $this->assertStringNotContainsString('Generic Instagram', $html);
        $this->assertStringContainsString('/features/about-linket', $html);
        $this->assertStringContainsString('https://x.com/linket', $html);
        $this->assertStringContainsString('/contact', $html);
        $this->assertStringNotContainsString('My Portal', $html);
        $this->assertStringNotContainsString('Legacy portal', $html);
        $this->assertStringContainsString('/myportal?recovery=1', $html);
        $this->assertStringContainsString('/account/purchases', $html);
    }
}
