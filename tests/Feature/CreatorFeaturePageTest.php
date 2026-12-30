<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use App\Models\User;
use Common\Pages\CustomPage;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CreatorFeaturePageTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    public function test_each_feature_menu_destination_has_public_content_and_a_canonical(): void
    {
        $urls = app(CanonicalUrl::class);
        $links = collect(config('feature-page-links'))->collapse()->keyBy('slug');
        $this->assertEqualsCanonicalizing(array_keys(config('feature-pages')), $links->keys()->all());

        foreach (config('feature-pages') as $slug => $feature) {
            $canonical = $urls->platform('features/'.$slug);
            $this->get($canonical, ['User-Agent' => 'Googlebot'])
                ->assertOk()
                ->assertSee('<h1 id="feature-title">'.e($feature['title']).'</h1>', false)
                ->assertSee('rel="canonical" href="'.$canonical.'"', false)
                ->assertSee('id="public-header-root"', false)
                ->assertSee('window.bootstrapData', false)
                ->assertSee('.public-guide-main a { color: var(--guide-accent);', false)
                ->assertSee('.public-guide-main li { margin:', false)
                ->assertDontSee('    a { color: var(--guide-accent);', false)
                ->assertDontSee('public-site-header', false)
                ->assertSeeText($feature['benefits_heading'])
                ->assertSeeText($feature['example_heading'])
                ->assertSeeText($feature['steps_heading'])
                ->assertSeeText('Frequently asked questions')
                ->assertSeeText($feature['cta'])
                ->assertSee($urls->platform($feature['image']))
                ->assertSee($urls->platform('register'))
                ->assertSee($urls->platform('features/'.$feature['related'][0]));
        }

        $confirmationImage = '/images/landing/feature-order-confirmation.webp';
        $this->get($urls->platform('features/creator-payments'))
            ->assertOk()
            ->assertSee('src="'.$urls->publicImage($confirmationImage).'"', false);

        $this->get('https://store.example.test/features/services')->assertNotFound();
    }

    public function test_course_feature_describes_current_purchases_area_beside_the_older_screenshot(): void
    {
        $this->get(app(CanonicalUrl::class)->platform('features/courses'))
            ->assertOk()
            ->assertSeeText('Learners now open their courses from Purchases.');
    }

    public function test_marketing_refresh_updates_only_the_original_feature_seed(): void
    {
        $slug = CustomPage::FEATURE_SLUG_PREFIX.'services';
        $title = 'Put your services in front of customers';
        $legacyBody = file_get_contents(base_path('tests/fixtures/feature-pages/legacy-services.html'));
        $page = DB::table('custom_pages')->where('slug', $slug)->where('type', CustomPage::FEATURE_TYPE);
        $page->update(['title' => $title, 'body' => $legacyBody]);
        $migration = require database_path('migrations/2026_12_08_190000_refresh_feature_page_marketing_copy.php');

        $migration->up();

        $url = app(CanonicalUrl::class)->platform('features/services');
        $this->get($url)
            ->assertOk()
            ->assertSeeText('Promote services and receive client inquiries')
            ->assertSeeText('Turn a recurring client request into a clear package');

        $editedFields = [
            ['title' => 'Services for independent studios', 'body' => $legacyBody],
            ['title' => $title, 'body' => '<p>Our editor wrote a new introduction.</p>'],
        ];
        foreach ($editedFields as $edited) {
            $page->update($edited);

            $migration->up();

            $this->assertDatabaseHas('custom_pages', ['slug' => $slug, ...$edited]);
        }
    }

    public function test_admin_can_edit_the_title_and_copy_from_custom_pages_at_the_stable_feature_url(): void
    {
        $slug = CustomPage::FEATURE_SLUG_PREFIX.'services';
        $page = CustomPage::query()
            ->where('slug', $slug)
            ->where('type', CustomPage::FEATURE_TYPE)
            ->first();

        if (!$page) {
            $page = CustomPage::factory()->create([
                'slug' => $slug,
                'type' => CustomPage::FEATURE_TYPE,
            ]);
        }

        $api = '/api/v1/custom-pages/'.$page->id;
        $public = app(CanonicalUrl::class)->platform('features/services');
        $this->withHeader('Referer', config('app.url'));

        $creator = User::factory()->create();
        $this->actingAs($creator)->getJson($api)->assertForbidden();

        $editor = User::factory()->create();
        $editor->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'custom_pages.update']));
        $this->actingAs($editor)->getJson($api)->assertOk()->assertJsonPath('data.id', $page->id);
        $this->putJson($api, [
            'title' => 'Help customers find your services',
            'slug' => 'renamed-feature',
            'body' => '<p>List tutoring or design services in your storefront.</p><h2>Publish a service</h2><p>Describe what you do.</p>',
        ])->assertOk();
        $this->assertSame($page->slug, $page->fresh()->slug);

        $this->get('/pages/'.$page->slug)->assertStatus(301)->assertRedirect($public);
        $this->get('/pages/'.$page->id)->assertStatus(301)->assertRedirect($public);
        $this->get($public)
            ->assertOk()
            ->assertSee('<title>Help customers find your services | Linket</title>', false)
            ->assertSee('name="description" content="List tutoring or design services in your storefront."', false)
            ->assertSee('<h2>Publish a service</h2>', false);
    }
}
