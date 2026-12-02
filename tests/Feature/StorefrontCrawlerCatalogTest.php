<?php

namespace Tests\Feature;

use App\CreatorServices\Models\CreatorService;
use Common\Core\Rendering\CrawlerDetector;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Support\CreatorProfileFixtures;
use Tests\TestCase;

class StorefrontCrawlerCatalogTest extends TestCase
{
    use CreatorProfileFixtures;
    use DatabaseTransactions;

    public function test_search_and_social_agents_get_public_catalog_without_a_schema_identity(): void
    {
        $this->withoutVite();
        $owner = $this->createUser();
        $workspace = $this->createWorkspace($owner);
        $store = $this->createBiolink(['user_id' => $owner->id, 'workspace_id' => $workspace->id]);
        $public = $this->createDigitalProduct($owner, $workspace, 'approved');
        $draft = $this->createDigitalProduct($owner, $workspace, 'draft');
        $public->update(['pending_review_snapshot' => ['title' => 'Published product name']]);
        $store->digitalProducts()->attach([$public->id, $draft->id]);
        CreatorService::query()->forceCreate([
            'store_id' => $store->id,
            'workspace_id' => $workspace->id,
            'user_id' => $owner->id,
            'title' => 'Published service',
            'slug' => 'published-service',
            'status' => 'published',
        ]);
        ActiveWorkspace::clearCache();

        $url = "/{$store->back_half}";
        foreach (['Googlebot/2.1', 'bingbot/2.0', 'OAI-SearchBot/1.0', 'facebookexternalhit/1.1'] as $agent) {
            $this->app->instance(CrawlerDetector::class, new CrawlerDetector());
            $this->get($url, ['User-Agent' => $agent])->assertOk()
                ->assertSee($url.'/products/'.$public->id.'">Published product name</a>', false)
                ->assertSee($url.'/services/published-service">Published service</a>', false)
                ->assertDontSee($public->title)
                ->assertDontSee($draft->title)
                ->assertDontSee('"@type":"ProfilePage"', false);
        }

        $this->get($url.'?preview=1', ['User-Agent' => 'OAI-SearchBot/1.0'])->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertDontSee('id="store-catalog-heading"', false);
        $store->update(['password' => 'protected']);
        $this->get($url, ['User-Agent' => 'OAI-SearchBot/1.0'])->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertDontSee('id="store-catalog-heading"', false)
            ->assertDontSee('Published product name');
    }
}
