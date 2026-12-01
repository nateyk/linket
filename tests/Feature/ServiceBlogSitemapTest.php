<?php

namespace Tests\Feature;

use App\Biolinks\Models\Biolink;
use App\Core\Seo\CanonicalUrl;
use App\Core\SitemapGenerator;
use App\CreatorServices\Models\CreatorService;
use App\Models\User;
use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class ServiceBlogSitemapTest extends TestCase
{
    use DatabaseTransactions;

    public function test_service_xml_includes_only_published_services_on_eligible_stores(): void
    {
        $store = $this->store();
        $private = $store->replicate();
        $private->fill(['back_half' => Str::random(12), 'password' => 'protected'])->save();
        $expired = $store->replicate();
        $expired->fill(['back_half' => Str::random(12), 'expires_at' => now()->subDay()])->save();
        $published = $this->service($store);
        $draft = $this->service($store, 'draft');
        $deleted = $this->service($store);
        $deleted->delete();
        $protected = $this->service($private);
        $expiredService = $this->service($expired);

        $entries = $this->entries([CreatorService::class]);
        $urls = app(CanonicalUrl::class);
        $url = fn (Biolink $store, CreatorService $service) =>
            $urls->service(['back_half' => $store->back_half], $service->slug);

        $this->assertArrayHasKey($url($store, $published), $entries);
        $this->assertNotEmpty($entries[$url($store, $published)]);
        $this->assertArrayNotHasKey($url($store, $draft), $entries);
        $this->assertArrayNotHasKey($url($store, $deleted), $entries);
        $this->assertArrayNotHasKey($url($private, $protected), $entries);
        $this->assertArrayNotHasKey($url($expired, $expiredService), $entries);
    }

    public function test_blog_xml_excludes_drafts_future_posts_and_empty_categories(): void
    {
        $category = BlogCategory::create(['name' => 'Public guides', 'slug' => 'public-'.Str::random(8)]);
        $empty = BlogCategory::create(['name' => 'Pending guides', 'slug' => 'pending-'.Str::random(8)]);
        $published = $this->article($category);
        $draft = $this->article($empty, 'draft');
        $future = $this->article($empty, 'published', now()->addWeek());
        $entries = $this->entries([BlogArticle::class, BlogCategory::class]);
        $urls = app(CanonicalUrl::class);

        $publicUrl = $urls->platform('blog/'.$published->slug);
        $categoryUrl = $urls->platform('blog/categories/'.$category->slug);
        $this->assertArrayHasKey($publicUrl, $entries);
        $this->assertArrayHasKey($categoryUrl, $entries);
        $this->assertSame('', $entries[$publicUrl]);
        $this->assertSame('', $entries[$categoryUrl]);
        $this->assertArrayNotHasKey($urls->platform('blog/'.$draft->slug), $entries);
        $this->assertArrayNotHasKey($urls->platform('blog/'.$future->slug), $entries);
        $this->assertArrayNotHasKey($urls->platform('blog/categories/'.$empty->slug), $entries);
    }

    private function entries(array $models): array
    {
        $generator = new class extends SitemapGenerator {
            public array $files = [];

            public function generateSelected(array $models): void
            {
                $queries = array_filter(
                    $this->getAppQueries(),
                    fn ($query) => in_array($query->getModel()::class, $models, true),
                );
                foreach ($queries as $query) {
                    $this->createSitemapForResource($query, $query->getModel()->getTable());
                }
            }

            protected function save(string $fileName)
            {
                $this->files[] = $this->currentXml."\n</urlset>";
                $this->currentXml = null;
                $this->currentLineCount = 0;
                $this->currentResourceSitemapCount++;
            }
        };
        $generator->generateSelected($models);
        $entries = [];
        foreach ($generator->files as $file) {
            $entries = $this->appendXmlEntries($entries, $file);
        }

        return $entries;
    }

    private function appendXmlEntries(array $entries, string $file): array
    {
        $xml = simplexml_load_string($file);
        $this->assertNotFalse($xml);
        foreach ($xml->url as $entry) {
            $location = (string) $entry->loc;
            $this->assertArrayNotHasKey($location, $entries);
            $entries[$location] = (string) $entry->lastmod;
        }

        return $entries;
    }

    private function store(): Biolink
    {
        $token = Str::lower(Str::random(12));
        $creator = User::query()->forceCreate([
            'name' => 'Creator '.$token,
            'username' => $token,
            'email' => $token.'@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        ActiveWorkspace::clearCache();

        return Biolink::query()->create([
            'back_half' => Str::random(12),
            'name' => 'Sitemap storefront',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);
    }

    private function service(Biolink $store, string $status = 'published'): CreatorService
    {
        return CreatorService::query()->create([
            'workspace_id' => $store->workspace_id,
            'user_id' => $store->user_id,
            'store_id' => $store->id,
            'title' => 'Creator service',
            'slug' => Str::lower(Str::random(12)),
            'currency' => 'ETB',
            'status' => $status,
        ]);
    }

    private function article(BlogCategory $category, string $status = 'published', $date = null): BlogArticle
    {
        return BlogArticle::create([
            'blog_category_id' => $category->id,
            'title' => 'Creator guide',
            'slug' => Str::lower(Str::random(12)),
            'body' => '<p>Guide body</p>',
            'status' => $status,
            'published_at' => $date ?? now()->subDay(),
        ]);
    }

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }
}
