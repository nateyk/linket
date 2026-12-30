<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use Tests\TestCase;

class CreatorGuideTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_guides_have_public_headings_and_canonicals_for_browsers_and_crawlers(): void
    {
        $urls = app(CanonicalUrl::class);
        $this->assertCount(4, config('creator-guides'));

        foreach (config('creator-guides') as $slug => $page) {
            $url = $urls->platform('features/'.$slug);
            $feature = config('feature-pages')[$slug] ?? null;
            foreach (['Mozilla/5.0', 'Googlebot'] as $agent) {
                $this->get($url, ['User-Agent' => $agent])
                    ->assertOk()
                    ->assertSeeText($feature['title'] ?? $page['title'])
                    ->assertSee('rel="canonical" href="'.$url.'"', false)
                    ->assertSee('name="theme-color"', false)
                    ->assertSee('id="public-header-root"', false)
                    ->assertSee('window.bootstrapData', false)
                    ->assertDontSee('public-site-header', false);
            }
        }
    }

    public function test_localized_guides_have_reciprocal_alternates_and_self_canonicals(): void
    {
        $urls = app(CanonicalUrl::class);
        settings()->set('i18n.enable', true);
        settings()->set('locale.default', 'en');
        app()->setLocale('en');
        foreach (config('creator-guides-am') as $slug => $guide) {
            $english = $urls->platform('features/'.$slug);
            $amharic = $urls->platform('am/features/'.$slug);

            $this->get($english)->assertOk()
                ->assertSee('rel="canonical" href="'.$english.'"', false)
                ->assertSee('hreflang="en" href="'.$english.'"', false)
                ->assertSee('hreflang="am" href="'.$amharic.'"', false);
            $response = $this->get($amharic, ['User-Agent' => 'Googlebot']);
            $response->assertOk()
                ->assertSee('<html lang="am"', false)
                ->assertSee('<h1>'.e($guide['title']).'</h1>', false)
                ->assertSee('rel="canonical" href="'.$amharic.'"', false)
                ->assertSee('hreflang="en" href="'.$english.'"', false)
                ->assertSee('hreflang="am" href="'.$amharic.'"', false);

            preg_match('/window\.bootstrapData = (\{.*?\});/s', $response->getContent(), $bootstrapDataMatch);
            $this->assertArrayHasKey(1, $bootstrapDataMatch);
            $bootstrapData = json_decode($bootstrapDataMatch[1], true, 512, JSON_THROW_ON_ERROR);
            $this->assertSame('am', $bootstrapData['i18n']['active']);
            $lines = collect($bootstrapData['i18n']['locales'])->firstWhere('language', 'am')['lines'];
            $this->assertNotSame('Features', $lines['Features']);
            $this->assertNotSame('Start free', $lines['Start free']);
            $response->assertSee('register?lang=am', false);

        }

        $this->get($urls->platform('am/features/creator-payments'))->assertNotFound();
    }

    public function test_guides_are_not_served_on_store_domains(): void
    {
        $this->get('https://store.example.test/features/downloads')->assertNotFound();
        $this->get('https://store.example.test/am/features/downloads')->assertNotFound();
    }
}
