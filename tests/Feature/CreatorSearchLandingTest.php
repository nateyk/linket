<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class CreatorSearchLandingTest extends TestCase
{
    use DatabaseTransactions;

    public function test_creator_pages_expose_distinct_metadata_and_navigation(): void
    {
        $this->withoutVite();
        $urls = app(CanonicalUrl::class);
        foreach ([
            'downloads' => 'Sell Digital Products in Ethiopia',
            'courses' => 'Sell Online Courses in Ethiopia',
            'link-in-bio' => 'Link in bio storefront for Ethiopian creators',
        ] as $slug => $title) {
            $url = $urls->platform('features/'.$slug);
            $this->get($url)->assertOk()
                ->assertSee('<title>'.$title.' | Linket</title>', false)
                ->assertSee('rel="canonical" href="'.$url.'"', false)
                ->assertSee('BreadcrumbList')
                ->assertSee('data-creator-cta="feature"', false);
        }
        $this->get($urls->platform('features/downloads'))->assertSeeText('Selling an ebook to readers in Ethiopia');
        $this->get($urls->platform('features/link-in-bio'))->assertSeeText('A practical layout for your bio link');
    }
}
