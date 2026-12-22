<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use App\Core\Seo\SitemapDiscoveryController;
use App\Core\SitemapGenerator;
use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Tests\TestCase;

class SitemapDiscoveryRefreshTest extends TestCase
{
    use DatabaseTransactions;

    private string $originalPublicPath;
    private string $temporaryPublicPath;

    protected function setUp(): void
    {
        parent::setUp();

        $this->originalPublicPath = public_path();
        $this->temporaryPublicPath = sys_get_temp_dir().'/linket-sitemap-'.Str::random(16);
        $this->app->usePublicPath($this->temporaryPublicPath);
        File::ensureDirectoryExists(public_path('storage/sitemaps'));
    }

    protected function tearDown(): void
    {
        $this->app->usePublicPath($this->originalPublicPath);
        File::deleteDirectory($this->temporaryPublicPath);
        parent::tearDown();
    }

    public function test_platform_robots_and_root_index_use_the_original_canonical_origin(): void
    {
        $urls = app(CanonicalUrl::class);
        $generator = $this->generator();
        $generator->generate();

        $controller = app(SitemapDiscoveryController::class);
        $request = Request::create($urls->platform('robots.txt'));
        $robots = $controller->robots($request);
        $this->assertSame(200, $robots->getStatusCode());
        $this->assertStringContainsString('Sitemap: '.$urls->platform('sitemap.xml'), $robots->getContent());

        $index = $controller->index(Request::create($urls->platform('sitemap.xml')));
        $this->assertSame('application/xml; charset=UTF-8', $index->headers->get('Content-Type'));
        $xml = simplexml_load_file($index->getFile()->getPathname());
        $this->assertNotFalse($xml);
        $this->assertContains($urls->platform('sitemap-static-urls-sitemap.xml'), array_map('strval', $xml->xpath('//*[local-name()="loc"]')));
        $this->assertCount(0, $xml->xpath('//*[local-name()="lastmod"]'));

        $shard = $controller->shard(Request::create($urls->platform('sitemap-static-urls-sitemap.xml')), 'static-urls-sitemap');
        $this->assertSame(200, $shard->getStatusCode());
        $this->assertFileExists($shard->getFile()->getPathname());
        $contents = file_get_contents($shard->getFile()->getPathname());
        foreach (array_keys(config('creator-guides') + config('feature-pages')) as $guide) {
            $this->assertStringContainsString($urls->platform('features/'.$guide), $contents);
        }
    }

    public function test_root_discovery_routes_are_registered_before_the_storefront_fallback(): void
    {
        $urls = app(CanonicalUrl::class);
        $routes = app('router')->getRoutes();
        foreach ([
            'robots.txt' => 'robots',
            'sitemap.xml' => 'index',
            'sitemap-static-urls-sitemap.xml' => 'shard',
            'storage/sitemaps/sitemap-index.xml' => 'legacy',
            'storage/sitemaps/static-urls-sitemap.xml' => 'legacy',
        ] as $path => $method) {
            $route = $routes->match(Request::create($urls->platform($path)));
            $this->assertSame(SitemapDiscoveryController::class.'@'.$method, $route->getActionName());
        }
    }

    public function test_blog_index_is_in_the_sitemap_only_when_a_post_is_public(): void
    {
        new BlogArticle;
        $scopes = BlogArticle::getAllGlobalScopes();
        $prefix = 'qa-'.Str::random(16);
        BlogArticle::addGlobalScope('sitemap-test-fixtures', fn ($query) => $query->where('slug', 'like', $prefix.'%'));

        try {
            $category = BlogCategory::create(['name' => 'QA guides', 'slug' => $prefix]);
            $article = BlogArticle::create([
                'blog_category_id' => $category->id,
                'title' => 'QA guide',
                'slug' => $prefix.'-guide',
                'body' => '<p>Fixture guide</p>',
                'status' => 'draft',
                'published_at' => now()->subDay(),
            ]);
            $urls = app(CanonicalUrl::class);
            $generator = $this->generator();
            $static = public_path('storage/sitemaps/static-urls-sitemap.xml');

            $generator->generate();
            $this->assertStringNotContainsString('<loc>'.$urls->platform('blog').'</loc>', File::get($static));

            $article->update(['status' => 'published', 'published_at' => now()->addDay()]);
            $this->generator()->generate();
            $this->assertStringNotContainsString('<loc>'.$urls->platform('blog').'</loc>', File::get($static));

            $article->update(['published_at' => now()->subMinute()]);
            $this->generator()->generate();
            $this->assertStringContainsString('<loc>'.$urls->platform('blog').'</loc>', File::get($static));

            $article->update(['status' => 'draft']);
            $this->generator()->generate();
            $this->assertStringNotContainsString('<loc>'.$urls->platform('blog').'</loc>', File::get($static));
        } finally {
            $currentScopes = BlogArticle::getAllGlobalScopes();
            $currentScopes[BlogArticle::class] = $scopes[BlogArticle::class] ?? [];
            BlogArticle::setAllGlobalScopes($currentScopes);
        }
    }

    public function test_platform_legacy_xml_routes_keep_existing_sitemap_links_working(): void
    {
        $this->generator()->generate();
        $urls = app(CanonicalUrl::class);
        $controller = app(SitemapDiscoveryController::class);

        foreach (['sitemap-index', 'static-urls-sitemap'] as $name) {
            $request = Request::create($urls->platform("storage/sitemaps/$name.xml"));
            $response = $controller->legacy($request, $name);
            $this->assertSame(200, $response->getStatusCode());
            $this->assertSame(public_path("storage/sitemaps/$name.xml"), $response->getFile()->getPathname());
        }
    }

    public function test_other_hosts_do_not_receive_platform_sitemap_discovery(): void
    {
        $controller = app(SitemapDiscoveryController::class);
        $request = Request::create('https://other-domain.example.test/robots.txt');
        $this->assertStringNotContainsString('Sitemap:', $controller->robots($request)->getContent());

        $this->expectException(NotFoundHttpException::class);
        $controller->index($request);
    }

    public function test_invalid_shard_names_are_not_served(): void
    {
        $controller = app(SitemapDiscoveryController::class);
        $request = Request::create(app(CanonicalUrl::class)->platform('sitemap.xml'));
        $this->expectException(NotFoundHttpException::class);
        $controller->shard($request, '../sitemap-index');
    }

    public function test_missing_shard_is_not_served(): void
    {
        $controller = app(SitemapDiscoveryController::class);
        $request = Request::create(app(CanonicalUrl::class)->platform('sitemap.xml'));
        $this->expectException(NotFoundHttpException::class);
        $controller->shard($request, 'blog-articles-sitemap-99');
    }

    public function test_missing_index_is_not_a_successful_empty_sitemap(): void
    {
        $controller = app(SitemapDiscoveryController::class);
        $request = Request::create(app(CanonicalUrl::class)->platform('sitemap.xml'));
        $this->expectException(NotFoundHttpException::class);
        $controller->index($request);
    }

    public function test_refresh_removes_only_stale_managed_shards_and_keeps_unchanged_files(): void
    {
        $stale = public_path('storage/sitemaps/blog-articles-sitemap-99.xml');
        $unmanaged = public_path('storage/sitemaps/external-sitemap-99.xml');
        File::put($stale, 'old');
        File::put($unmanaged, 'keep');
        $generator = $this->generator();
        $generator->generate();
        $this->assertFileDoesNotExist($stale);
        $this->assertSame('keep', File::get($unmanaged));

        $index = public_path('storage/sitemaps/sitemap-index.xml');
        $original = File::get($index);
        $timestamp = time() - 3600;
        touch($index, $timestamp);
        // A new instance mirrors the scheduled command's next execution.
        $this->generator()->generate();
        clearstatcache(true, $index);
        $this->assertSame($original, File::get($index));
        $this->assertSame($timestamp, filemtime($index));
    }

    private function generator(): SitemapGenerator
    {
        return new class extends SitemapGenerator {
            protected function getAppQueries(): array
            {
                return [];
            }
        };
    }
}
