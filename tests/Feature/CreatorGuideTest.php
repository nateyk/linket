<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use Tests\TestCase;

class CreatorGuideTest extends TestCase
{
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
                    ->assertSee($urls->platform('pricing'));
            }
        }
    }

    public function test_localized_guides_have_reciprocal_alternates_and_self_canonicals(): void
    {
        $urls = app(CanonicalUrl::class);
        foreach (config('creator-guides-am') as $slug => $guide) {
            $english = $urls->platform('features/'.$slug);
            $amharic = $urls->platform('am/features/'.$slug);

            $this->get($english)->assertOk()
                ->assertSee('rel="canonical" href="'.$english.'"', false)
                ->assertSee('hreflang="en" href="'.$english.'"', false)
                ->assertSee('hreflang="am" href="'.$amharic.'"', false);
            $this->get($amharic, ['User-Agent' => 'Googlebot'])->assertOk()
                ->assertSee('<html lang="am">', false)
                ->assertSee('<h1>'.e($guide['title']).'</h1>', false)
                ->assertSee('rel="canonical" href="'.$amharic.'"', false)
                ->assertSee('hreflang="en" href="'.$english.'"', false)
                ->assertSee('hreflang="am" href="'.$amharic.'"', false);
        }

        $this->get($urls->platform('am/features/creator-payments'))->assertNotFound();
    }

    public function test_guides_are_not_served_on_store_domains(): void
    {
        $this->get('https://store.example.test/features/downloads')->assertNotFound();
        $this->get('https://store.example.test/am/features/downloads')->assertNotFound();
    }
}
