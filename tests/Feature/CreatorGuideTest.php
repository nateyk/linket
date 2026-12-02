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
            foreach (['Mozilla/5.0', 'Googlebot'] as $agent) {
                $this->get($url, ['User-Agent' => $agent])
                    ->assertOk()
                    ->assertSee('<h1>'.e($page['title']).'</h1>', false)
                    ->assertSee('rel="canonical" href="'.$url.'"', false)
                    ->assertSee($urls->platform('pricing'));
            }
        }
    }

    public function test_guides_are_not_served_on_store_domains(): void
    {
        $this->get('https://store.example.test/features/downloads')->assertNotFound();
    }
}
