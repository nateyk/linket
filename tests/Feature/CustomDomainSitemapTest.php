<?php

namespace Tests\Feature;

use App\Biolinks\Models\Biolink;
use App\Core\Seo\SitemapDiscoveryController;
use App\Courses\Models\Course;
use App\CreatorServices\Models\CreatorService;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Common\Domains\CustomDomain;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Files\FileEntry;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Tests\TestCase;

class CustomDomainSitemapTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.enable_custom_domains' => true, 'app.dynamic_app_url' => true]);
    }

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_owned_domain_contains_only_eligible_owned_store_and_catalog_urls(): void
    {
        $owner = $this->creator();
        $domain = $this->domain($owner);
        $store = $this->store($owner, $domain);
        $other = $this->creator();
        $this->store($other, $domain);
        $protected = $this->store($owner, $domain, ['password' => 'protected']);
        $this->store($owner, $domain, ['expires_at' => now()->subDay()]);
        $collision = $this->store($owner, $domain);
        $this->store($other, null, ['back_half' => $collision->back_half, 'domain_id' => 0]);
        $differentDomain = $this->domain($other);
        $different = $this->store($other, $differentDomain);

        $course = $this->course($store, $owner, true);
        $download = $this->download($store, $owner, true);
        $noindex = $this->download($store, $owner, true);
        $noindex->update(['pending_review_snapshot' => ['seo_noindex' => true]]);
        $missingFile = $this->download($store, $owner, false);
        $unpublished = $this->course($store, $owner, false);
        $foreignCourse = $this->course($store, $other, true);
        $service = $this->service($store, $owner);
        $draft = $this->service($store, $owner, 'draft');
        $foreignService = $this->service($store, $other);
        $this->service($protected, $owner);

        $base = $domain->host.'/'.$store->back_half;
        $expected = [$base, $base.'/products/'.$course->id, $base.'/products/'.$download->id, $base.'/services/'.$service->slug];
        $locations = $this->locations($domain);
        $this->assertEqualsCanonicalizing($expected, $locations);
        $this->assertSame(count($expected), count(array_unique($locations)));

        $this->assertEqualsCanonicalizing([$differentDomain->host.'/'.$different->back_half], $this->locations($differentDomain));
        $this->assertNotContains($base.'/products/'.$unpublished->id, $locations);
        $this->assertNotContains($base.'/products/'.$noindex->id, $locations);
        $this->assertNotContains($base.'/products/'.$missingFile->id, $locations);
        $this->assertNotContains($base.'/products/'.$foreignCourse->id, $locations);
        $this->assertNotContains($base.'/services/'.$draft->slug, $locations);
        $this->assertNotContains($base.'/services/'.$foreignService->slug, $locations);
    }

    public function test_domain_discovery_fails_closed_after_archive_or_ambiguous_registration(): void
    {
        $owner = $this->creator();
        $domain = $this->domain($owner);
        $controller = app(SitemapDiscoveryController::class);
        $request = Request::create($domain->host.'/robots.txt');
        $this->assertStringContainsString('Sitemap: '.$domain->host.'/sitemap.xml', $controller->robots($request)->getContent());

        $ambiguous = $this->domain($owner, parse_url($domain->host, PHP_URL_HOST));
        $this->assertStringNotContainsString('Sitemap:', $controller->robots($request)->getContent());
        $ambiguous->forceDelete();
        $domain->delete();
        $this->assertStringNotContainsString('Sitemap:', $controller->robots($request)->getContent());
        $this->expectException(NotFoundHttpException::class);
        $controller->index($request);
    }

    public function test_custom_domain_cannot_read_legacy_platform_files(): void
    {
        $domain = $this->domain($this->creator());
        $controller = app(SitemapDiscoveryController::class);
        $request = Request::create($domain->host.'/storage/sitemaps/sitemap-index.xml');

        $this->expectException(NotFoundHttpException::class);
        $controller->legacy($request, 'sitemap-index');
    }

    public function test_global_or_noncanonical_domain_is_not_advertised(): void
    {
        $domain = $this->domain($this->creator());
        $controller = app(SitemapDiscoveryController::class);
        $http = Request::create(str_replace('https://', 'http://', $domain->host).'/robots.txt');
        $this->assertStringNotContainsString('Sitemap:', $controller->robots($http)->getContent());
        $domain->update(['global' => true]);
        $this->assertStringNotContainsString('Sitemap:', $controller->robots(Request::create($domain->host.'/robots.txt'))->getContent());
    }

    private function locations(CustomDomain $domain): array
    {
        $response = app(SitemapDiscoveryController::class)->index(Request::create($domain->host.'/sitemap.xml'));
        $this->assertSame(200, $response->getStatusCode());
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $xml = simplexml_load_string($response->getContent());
        $this->assertNotFalse($xml);

        return array_map('strval', $xml->xpath('//*[local-name()="loc"]'));
    }

    private function creator(): User
    {
        $token = Str::lower(Str::random(12));

        return User::query()->forceCreate([
            'name' => 'Creator '.$token,
            'username' => $token,
            'email' => $token.'@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
    }

    private function domain(User $owner, ?string $host = null): CustomDomain
    {
        return CustomDomain::query()->create([
            'host' => $host ?? 'https://'.Str::lower(Str::random(12)).'.example.test',
            'user_id' => $owner->id,
            'workspace_id' => 0,
            'global' => false,
        ]);
    }

    private function store(User $owner, ?CustomDomain $domain, array $attributes = []): Biolink
    {
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($owner);

        return Biolink::query()->create([
            'name' => 'Sitemap storefront',
            'back_half' => Str::lower(Str::random(12)),
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
            'domain_id' => $domain?->id,
            ...$attributes,
        ]);
    }

    private function course(Biolink $store, User $owner, bool $published): DigitalProduct
    {
        $product = DigitalProduct::query()->create([
            'workspace_id' => $store->workspace_id,
            'user_id' => $owner->id,
            'title' => 'Sitemap course',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'status' => 'approved',
            'approved_at' => now(),
            'type' => 'course',
        ]);
        Course::query()->create([
            'digital_product_id' => $product->id,
            'published_at' => $published ? now() : null,
        ]);
        $product->biolinks()->attach($store->id);

        return $product;
    }

    private function download(Biolink $store, User $owner, bool $withFile): DigitalProduct
    {
        $product = DigitalProduct::query()->create([
            'workspace_id' => $store->workspace_id,
            'user_id' => $owner->id,
            'title' => 'Sitemap download',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'status' => 'approved',
            'type' => 'digital',
        ]);
        $product->biolinks()->attach($store->id);
        if ($withFile) {
            $file = FileEntry::query()->create([
                'name' => 'download.pdf',
                'file_name' => Str::random(20),
                'file_size' => 1024,
                'mime' => 'application/pdf',
                'extension' => 'pdf',
                'type' => 'file',
                'workspace_id' => $store->workspace_id,
                'owner_id' => $owner->id,
            ]);
            $product->files()->attach($file->id);
        }

        return $product;
    }

    private function service(Biolink $store, User $owner, string $status = 'published'): CreatorService
    {
        return CreatorService::query()->create([
            'workspace_id' => $store->workspace_id,
            'user_id' => $owner->id,
            'store_id' => $store->id,
            'title' => 'Creator service',
            'slug' => Str::lower(Str::random(12)),
            'currency' => 'ETB',
            'status' => $status,
        ]);
    }
}
