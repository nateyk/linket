<?php

namespace Tests\Feature;

use App\Biolinks\Models\Biolink;
use App\Models\User;
use Common\Core\Rendering\CrawlerDetector;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * The store editor frames the public page with ?preview=1. A crawler user
 * agent on that URL must still get the SPA shell — the prerender exists for
 * search/social scrapers, not for the editor's own phone preview — while the
 * loader data stays byte-identical to a regular visit (A-20).
 */
class StorePreviewPrerenderTest extends TestCase
{
    use DatabaseTransactions;

    private const PREVIEW_MARKER = '<h1>Prerender Marker Store</h1>';

    private ?string $originalUserAgent = null;

    protected function tearDown(): void
    {
        if ($this->originalUserAgent !== null) {
            $_SERVER['HTTP_USER_AGENT'] = $this->originalUserAgent;
        } else {
            unset($_SERVER['HTTP_USER_AGENT']);
        }
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_crawler_without_preview_still_gets_the_prerendered_page(): void
    {
        $biolink = $this->previewBiolink();
        ActiveWorkspace::clearCache();

        $response = $this->withCrawlerAgent("/{$biolink->back_half}");

        $response->assertOk();
        $response->assertSee(self::PREVIEW_MARKER, false);
        $response->assertHeaderMissing('X-Robots-Tag');
    }

    public function test_creator_metadata_matches_for_public_agents_and_preview_is_noindex(): void
    {
        $store = $this->previewBiolink();
        $store->forceFill([
            'builder_mode' => 'creator_profile',
            'profile_config' => ['seo_entity' => 'Person', 'display_name' => 'Mela Studio', 'bio' => 'Digital art lessons'],
        ])->save();
        ActiveWorkspace::clearCache();
        $path = '/'.$store->back_half;

        foreach ([$this->withBrowserAgent($path), $this->withCrawlerAgent($path)] as $response) {
            $response->assertOk()->assertSee('<title>Mela Studio</title>', false)
                ->assertSee('"@type":"Person"', false)
                ->assertSee('property="og:description" content="Digital art lessons"', false);
        }
        $this->withCrawlerAgent($path.'?preview=1')->assertHeader('X-Robots-Tag', 'noindex, nofollow');
    }

    public function test_search_opt_out_keeps_the_store_public_for_both_agents(): void
    {
        $store = $this->previewBiolink();
        $store->forceFill([
            'builder_mode' => 'creator_profile',
            'profile_config' => ['seo_entity' => 'Person', 'seo_title' => 'Art & Design', 'seo_noindex' => true],
        ])->save();
        ActiveWorkspace::clearCache();
        $path = '/'.$store->back_half;
        foreach ([$this->withCrawlerAgent($path), $this->withBrowserAgent($path)] as $response) {
            $response->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow')
                ->assertDontSee('"@type":"ProfilePage"', false)
                ->assertSee('<title>Art &amp; Design</title>', false);
        }
    }

    public function test_password_store_does_not_publish_profile_meta_tags(): void
    {
        $store = $this->previewBiolink();
        $store->forceFill(['password' => 'protected'])->save();
        ActiveWorkspace::clearCache();

        $this->withCrawlerAgent('/'.$store->back_half)
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertDontSee('<title>Prerender Marker Store</title>', false);
    }

    public function test_isolated_browser_qa_bypass_requires_disposable_environment(): void
    {
        $previous = getenv('LINKET_ISOLATED_E2E');
        $connection = config('database.default');
        $databaseKey = "database.connections.{$connection}.database";
        $originalDatabase = config($databaseKey);
        $originalUrl = config('app.url');
        $originalRequest = app('request');

        try {
            putenv('LINKET_ISOLATED_E2E=1');
            config(['app.url' => 'http://127.0.0.1:8081', $databaseKey => 'belink_test']);
            app()->instance('request', \Illuminate\Http\Request::create('/?_escaped_fragment_=1'));

            $this->assertFalse((new CrawlerDetector())->isCrawler());

            config([$databaseKey => 'production']);
            $this->assertTrue((new CrawlerDetector())->isCrawler());

            config([$databaseKey => 'belink_test', 'app.url' => 'https://public.example.test']);
            $this->assertTrue((new CrawlerDetector())->isCrawler());

            config(['app.url' => 'http://127.0.0.1:8081']);
            putenv('LINKET_ISOLATED_E2E=0');
            $this->assertTrue((new CrawlerDetector())->isCrawler());
        } finally {
            config(['app.url' => $originalUrl, $databaseKey => $originalDatabase]);
            app()->instance('request', $originalRequest);
            putenv($previous === false ? 'LINKET_ISOLATED_E2E' : 'LINKET_ISOLATED_E2E='.$previous);
        }
    }

    public function test_storefront_metadata_matches_between_browser_and_crawler(): void
    {
        $biolink = $this->previewBiolink();
        ActiveWorkspace::clearCache();

        $canonical = app(\App\Core\Seo\CanonicalUrl::class)->storefront([
            'back_half' => $biolink->back_half,
        ]);

        foreach ([
            $this->withBrowserAgent("/{$biolink->back_half}?utm_source=campaign"),
            $this->withCrawlerAgent("/{$biolink->back_half}?utm_source=campaign"),
        ] as $response) {
            $html = $response->assertOk()->getContent();
            // The SPA also serializes SEO markup into bootstrap JavaScript.
            // Count actual head elements, not markup inside script strings.
            $document = new \DOMDocument();
            $this->assertTrue($document->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET));
            $xpath = new \DOMXPath($document);
            $this->assertSame(1, $xpath->query('/html/head/title')->length);
            $this->assertSame('Prerender Marker Store', trim($xpath->evaluate('string(/html/head/title)')));
            $this->assertSame(1, $xpath->query('/html/head/link[@rel="canonical"]')->length);
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/meta[@property="og:url"]/@content)'));
            $this->assertSame('Prerender Marker Store', $xpath->evaluate('string(/html/head/meta[@name="twitter:title"]/@content)'));
            $this->assertSame(1, $xpath->query('/html/head/meta[@name="description"]')->length);
        }
    }

    public function test_headless_chrome_with_preview_param_gets_the_spa_shell(): void
    {
        $biolink = $this->previewBiolink();
        ActiveWorkspace::clearCache();

        // HeadlessChrome matches CrawlerDetect's "headless" pattern, so
        // without the preview check this would (wrongly) serve the prerender.
        $response = $this->withCrawlerAgent("/{$biolink->back_half}?preview=1");

        $response->assertOk();
        $response->assertDontSee(self::PREVIEW_MARKER, false);
        $response->assertSee('window.bootstrapData', false);
        $response->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $response->assertSee('<meta name="robots" content="noindex, nofollow"', false);
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
    }

    public function test_preview_param_sends_the_same_loader_data_as_a_regular_visit(): void
    {
        $biolink = $this->previewBiolink();
        ActiveWorkspace::clearCache();

        // A regular browser visit: not a crawler, so this is the SPA shell
        // even before the fix.
        $normal = $this->withBrowserAgent("/{$biolink->back_half}")->assertOk();

        // Crawler UA + preview=1: must also be the SPA shell (red before the
        // fix), carrying exactly the same page data.
        $preview = $this->withCrawlerAgent("/{$biolink->back_half}?preview=1")->assertOk();
        $preview->assertDontSee(self::PREVIEW_MARKER, false);

        $this->assertSame(
            $this->bootstrapLoader($normal->getContent()),
            $this->bootstrapLoader($preview->getContent()),
            'preview=1 may change only the render strategy, never the data sent to the client.',
        );
    }

    public function test_unknown_store_subpath_returns_a_real_404(): void
    {
        $biolink = $this->previewBiolink();
        ActiveWorkspace::clearCache();

        $this->withCrawlerAgent("/{$biolink->back_half}/not-a-page")
            ->assertNotFound()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertDontSee(self::PREVIEW_MARKER, false);
    }

    public function test_storefront_sitemap_contains_only_eligible_platform_stores(): void
    {
        $public = $this->previewBiolink();
        $makeStore = function (array $attributes) use ($public): Biolink {
            $store = $public->replicate();
            $store->fill(['back_half' => Str::random(12), ...$attributes])->save();

            return $store;
        };
        $unlisted = $makeStore(['builder_mode' => 'creator_profile', 'profile_config' => ['seo_noindex' => true]]);
        $private = $makeStore(['password' => 'protected']);
        $expired = $makeStore(['expires_at' => now()->subDay()]);
        $future = $makeStore(['activates_at' => now()->addDay()]);
        $archived = $makeStore([]);
        $archived->delete();
        $custom = $makeStore(['domain_id' => 999999]);
        $reserved = $makeStore(['back_half' => 'pricing']);
        $quota = $makeStore(['clicks_count' => 2]);
        $quota->rules()->create(['type' => 'exp_clicks', 'key' => '2', 'value' => '']);
        $collision = $makeStore([]);
        $makeStore(['back_half' => $collision->back_half, 'domain_id' => 0]);

        $generator = new class extends \App\Core\SitemapGenerator {
            public array $files = [];

            public function generateStores(): void
            {
                $query = collect($this->getAppQueries())->first(fn ($query) => $query->getModel() instanceof Biolink);
                $this->createSitemapForResource($query, 'stores');
            }

            protected function save(string $fileName)
            {
                $this->files[] = $this->currentXml."\n</urlset>";
                $this->currentXml = null;
                $this->currentLineCount = 0;
                $this->currentResourceSitemapCount++;
            }
        };

        $generator->generateStores();
        $locations = [];
        foreach ($generator->files as $file) {
            $xml = simplexml_load_string($file);
            $this->assertNotFalse($xml);
            $xml->registerXPathNamespace('s', 'http://www.sitemaps.org/schemas/sitemap/0.9');
            $locations = array_merge($locations, array_map('strval', $xml->xpath('//s:loc')));
        }

        $urls = app(\App\Core\Seo\CanonicalUrl::class);
        $this->assertContains($urls->platform($public->back_half), $locations);
        foreach ([$unlisted, $private, $expired, $future, $archived, $custom, $reserved, $quota, $collision] as $excluded) {
            $this->assertNotContains($urls->platform($excluded->back_half), $locations);
        }
    }

    public function test_sitemap_owner_access_checks_use_eager_loaded_relationships(): void
    {
        $public = $this->previewBiolink();
        $other = $this->previewBiolink();
        $banned = $this->previewBiolink();
        $owner = $banned->user()->firstOrFail();
        $owner->createBan(['permanent' => true, 'created_by_id' => $owner->id]);

        $eligibility = app(\App\Core\Seo\StorefrontSitemapEligibility::class);
        $stores = $eligibility->query()->whereKey([$public->id, $other->id, $banned->id])->get()->keyBy('id');

        foreach ($stores as $store) {
            $this->assertTrue($store->relationLoaded('user'));
            $this->assertTrue($store->user->relationLoaded('roles'));
            $this->assertTrue($store->user->relationLoaded('subscriptions'));
            $this->assertTrue($store->user->relationLoaded('bans'));
        }

        $this->assertTrue($eligibility->allows($stores[$public->id]));
        $this->assertFalse($eligibility->allows($stores[$banned->id]));
    }

    private function previewBiolink(): Biolink
    {
        $creator = $this->createCreator();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);

        return Biolink::query()->create([
            'back_half' => Str::random(8),
            'name' => 'Prerender Marker Store',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);
    }

    /**
     * CrawlerDetect reads the PHP global, not the Symfony request bag, so a
     * crawler test must set both the request header and $_SERVER.
     */
    private function withCrawlerAgent(string $uri)
    {
        return $this->withUserAgent(
            $uri,
            'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
        );
    }

    private function withBrowserAgent(string $uri)
    {
        return $this->withUserAgent(
            $uri,
            'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
        );
    }

    private function withUserAgent(string $uri, string $userAgent)
    {
        $this->originalUserAgent ??= $_SERVER['HTTP_USER_AGENT'] ?? null;
        $_SERVER['HTTP_USER_AGENT'] = $userAgent;

        // A test's requests share one container, so CrawlerDetector's
        // memoized result would leak from the previous request. Production
        // gives every request a fresh detector — reset only that singleton.
        $this->app->instance(CrawlerDetector::class, new CrawlerDetector());

        return $this->withHeader('User-Agent', $userAgent)->get($uri);
    }

    /**
     * The `loaders.linkeablePage` payload embedded as window.bootstrapData
     * in the SPA shell.
     */
    private function bootstrapLoader(string $html): mixed
    {
        $this->assertSame(
            1,
            preg_match('/window\.bootstrapData = (.*?);\s*<\/script>/s', $html, $matches),
            'Expected exactly one window.bootstrapData block in the SPA shell.',
        );

        $decoded = json_decode(trim($matches[1]), true);
        $this->assertSame(
            JSON_ERROR_NONE,
            json_last_error(),
            'window.bootstrapData must contain valid JSON: '.json_last_error_msg(),
        );

        return $decoded['loaders']['linkeablePage'] ?? null;
    }

    private function createCreator(): User
    {
        $token = Str::lower(Str::random(12));

        return User::query()->forceCreate([
            'name' => 'Creator '.$token,
            'username' => $token,
            'email' => "{$token}@example.test",
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
    }
}
