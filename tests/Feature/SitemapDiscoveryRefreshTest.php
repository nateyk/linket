<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use App\Core\Seo\SitemapDiscoveryController;
use App\Core\SitemapGenerator;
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
    }

    public function test_root_discovery_routes_are_registered_before_the_storefront_fallback(): void
    {
        $urls = app(CanonicalUrl::class);
        $routes = app('router')->getRoutes();
        foreach ([
            'robots.txt' => 'robots',
            'sitemap.xml' => 'index',
            'sitemap-static-urls-sitemap.xml' => 'shard',
        ] as $path => $method) {
            $route = $routes->match(Request::create($urls->platform($path)));
            $this->assertSame(SitemapDiscoveryController::class.'@'.$method, $route->getActionName());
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
