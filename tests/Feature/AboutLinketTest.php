<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use Common\Settings\Themes\CssTheme;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class AboutLinketTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_about_links_to_helpful_platform_pages_and_has_a_canonical(): void
    {
        $urls = app(CanonicalUrl::class);
        $url = $urls->platform('features/about-linket');

        $response = $this->get($url, ['User-Agent' => 'OAI-SearchBot/1.0'])
            ->assertOk()
            ->assertSee('<h1>About Linket</h1>', false)
            ->assertSee('<title>About Linket | Digital Business Platform in Ethiopia</title>', false)
            ->assertSee('Discover how Ethiopian creators, teachers and small businesses can sell downloads and courses', false)
            ->assertSee('rel="canonical" href="'.$url.'"', false)
            ->assertSee($urls->platform('pricing'))
            ->assertSee($urls->platform('contact'))
            ->assertSee('href="'.$urls->platform('register').'"', false)
            ->assertSee($urls->platform('features/creator-payments'));

        foreach (['courses', 'downloads', 'services', 'storefront-builder'] as $feature) {
            $response->assertSee('href="'.$urls->platform('features/'.$feature).'"', false);
        }

        $this->get('https://store.example.test/features/about-linket')->assertNotFound();
    }

    public function test_about_page_uses_english_for_its_html_and_header_when_default_locale_is_amharic(): void
    {
        $urls = app(CanonicalUrl::class);
        settings()->set('i18n.enable', true);
        settings()->set('locale.default', 'am');

        $response = $this->get($urls->platform('features/about-linket'));

        $response->assertOk()->assertSee('<html lang="en"', false);
        preg_match('/window\.bootstrapData = (\{.*?\});/s', $response->getContent(), $bootstrapDataMatch);
        $this->assertArrayHasKey(1, $bootstrapDataMatch);
        $bootstrapData = json_decode($bootstrapDataMatch[1], true, 512, JSON_THROW_ON_ERROR);
        $this->assertSame('en', $bootstrapData['i18n']['active']);
    }

    public function test_public_guide_loads_the_selected_google_font(): void
    {
        $theme = CssTheme::query()
            ->where('type', 'site')
            ->where('default_light', true)
            ->firstOrFail();
        $theme->font = ['family' => 'Roboto', 'google' => true];
        $theme->save();

        $this->get(app(CanonicalUrl::class)->platform('features/about-linket'))
            ->assertOk()
            ->assertSee(
                'fonts.googleapis.com/css2?family=Roboto:wght@400;500;600;700&display=swap',
                false,
            );
    }
}
