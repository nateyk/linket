<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use Tests\TestCase;

class AboutLinketTest extends TestCase
{
    public function test_about_links_to_helpful_platform_pages_and_has_a_canonical(): void
    {
        $urls = app(CanonicalUrl::class);
        $url = $urls->platform('features/about-linket');

        $this->get($url, ['User-Agent' => 'OAI-SearchBot/1.0'])
            ->assertOk()
            ->assertSee('<h1>About Linket</h1>', false)
            ->assertSee('rel="canonical" href="'.$url.'"', false)
            ->assertSee($urls->platform('pricing'))
            ->assertSee($urls->platform('contact'))
            ->assertSee($urls->platform('features/creator-payments'));

        $this->get('https://store.example.test/features/about-linket')->assertNotFound();
    }
}
