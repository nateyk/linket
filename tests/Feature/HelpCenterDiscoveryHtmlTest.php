<?php

namespace Tests\Feature;

use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use App\Core\Seo\HelpCenterDiscovery;
use Common\Permissions\Models\Permission;
use Common\Roles\Models\Role;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class HelpCenterDiscoveryHtmlTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $guest = Role::query()->firstOrCreate(
            ['guests' => true],
            ['name' => 'Guests', 'type' => 'users', 'internal' => true, 'default' => false],
        );
        $permission = Permission::query()->firstOrCreate(['name' => 'articles.view']);
        $guest->permissions()->syncWithoutDetaching([$permission->id]);
        app()->forgetInstance('guestRole');
        $this->withoutVite();
    }

    public function test_help_landing_exposes_only_guest_visible_discovery_links_in_initial_html(): void
    {
        $role = Role::query()->create([
            'name' => 'Private '.Str::random(10), 'type' => 'users',
            'default' => false, 'guests' => false, 'internal' => false,
        ]);
        $root = HcCategory::query()->create(['name' => 'QA Public root', 'position' => -1000]);
        $section = HcCategory::query()->create(['name' => 'QA Public section', 'parent_id' => $root->id]);
        $empty = HcCategory::query()->create(['name' => 'QA Empty section', 'parent_id' => $root->id]);
        $private = HcCategory::query()->create([
            'name' => 'QA Private section', 'parent_id' => $root->id, 'visible_to_role' => $role->id,
        ]);
        $article = $this->article($section, 'የሽያጭ መመሪያ');
        $this->article($section, 'QA Draft article', draft: true);
        $this->article($section, 'QA Restricted article', role: $role->id);
        $this->article($private, 'QA Private placement');

        foreach (['/hc', '/help'] as $path) {
            foreach (['Mozilla/5.0', 'Googlebot'] as $agent) {
                $response = $this->get($path, ['User-Agent' => $agent])->assertOk();
                $document = new \DOMDocument();
                $document->loadHTML('<?xml encoding="UTF-8">'.$response->getContent(), LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET);
                $xpath = new \DOMXPath($document);
                $main = '//*[@id="root"]//main';
                $this->assertGreaterThan(0, $xpath->query($main.'//h1')->length);
                $this->assertGreaterThan(0, $xpath->query($main.'//a[starts-with(@href, "/hc/categories/'.$section->id.'/")]')->length);
                $this->assertGreaterThan(0, $xpath->query($main.'//a[starts-with(@href, "/hc/categories/'.$empty->id.'/")]')->length);
                $this->assertGreaterThan(0, $xpath->query($main.'//a[starts-with(@href, "/hc/articles/'.$article->id.'/")]')->length);
                $text = $xpath->evaluate('string('.$main.')');
                $this->assertStringContainsString('የሽያጭ መመሪያ', $text);
                foreach (['QA Private section', 'QA Draft article', 'QA Restricted article', 'QA Private placement'] as $hidden) {
                    $this->assertStringNotContainsString($hidden, $text);
                }
            }
        }
    }

    public function test_preview_does_not_render_public_discovery_content(): void
    {
        $response = $this->get('/hc?settingsPreview=true')->assertOk();
        $response->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $response->assertDontSee('data-help-discovery', false);
    }

    public function test_guest_permission_is_required_for_discovery(): void
    {
        $guest = app('guestRole');
        $guest->permissions()->detach(Permission::query()->where('name', 'articles.view')->value('id'));
        app()->forgetInstance('guestRole');

        $this->get('/hc')->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertDontSee('data-help-discovery', false);
    }

    public function test_directory_uses_bounded_eager_queries(): void
    {
        for ($i = 0; $i < 3; $i++) {
            $root = HcCategory::query()->create(['name' => "QA Root {$i}", 'position' => -1000 + $i]);
            $section = HcCategory::query()->create(['name' => "QA Section {$i}", 'parent_id' => $root->id]);
            $this->article($section, "QA Article {$i}");
        }
        app('guestRole');
        DB::enableQueryLog();
        try {
            $categories = app(HelpCenterDiscovery::class)->categories();
            foreach ($categories as $category) {
                $category->articles->count();
                foreach ($category->sections as $section) {
                    $section->articles->count();
                }
            }
            $this->assertLessThanOrEqual(4, count(DB::getQueryLog()));
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }

    private function article(HcCategory $section, string $title, ?int $role = null, bool $draft = false): HcArticle
    {
        $article = HcArticle::query()->create([
            'title' => $title, 'slug' => Str::slug($title) ?: 'guide', 'body' => '<p>Help</p>',
            'draft' => $draft, 'visible_to_role' => $role,
        ]);
        $article->categories()->attach([$section->id, $section->parent_id]);
        return $article;
    }
}
