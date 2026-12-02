<?php

namespace Tests\Feature;

use App\Biolinks\Models\Biolink;
use App\CreatorServices\Models\CreatorService;
use App\Models\User;
use Common\Files\FileEntry;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class ServicePublicSeoTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_crawler_gets_prerendered_service_page(): void
    {
        [$store, $service] = $this->visibleService();
        ActiveWorkspace::clearCache();

        $response = $this->get("/{$store->back_half}/services/{$service->slug}?_escaped_fragment_=");

        $response->assertOk();
        $response->assertSee('<h1>Brand identity sprint</h1>', false);
        $response->assertSee('rel="canonical"', false);
        $response->assertSee('twitter:title', false);
        $response->assertSee('application/ld+json', false);

        $schema = $this->decodeJsonLd($response->getContent());

        $this->assertSame('https://schema.org', $schema['@context']);
        $this->assertSame('Service', $schema['@type']);
        $this->assertSame('Brand identity sprint', $schema['name']);
        // The cover the creator set must reach the crawler, not just the app.
        $this->assertNotEmpty($schema['image']);
        $this->assertStringEndsWith('.jpg', $schema['image']);
    }

    public function test_canonical_and_social_metadata_match_for_browser_and_crawler(): void
    {
        [$store, $service] = $this->visibleService();
        ActiveWorkspace::clearCache();
        $canonical = app(\App\Core\Seo\CanonicalUrl::class)->storefront([
            'back_half' => $store->back_half,
        ]).'/services/'.$service->slug;

        foreach (['?utm_source=campaign', '?_escaped_fragment_=&utm_source=campaign'] as $query) {
            $html = $this->get("/{$store->back_half}/services/{$service->slug}".$query)->assertOk()->getContent();
            $document = new \DOMDocument();
            $this->assertTrue($document->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET));
            $xpath = new \DOMXPath($document);

            $this->assertSame('UTF-8', strtoupper($xpath->evaluate('string(/html/head/meta[@charset]/@charset)')));
            $this->assertSame(1, $xpath->query('/html/head/title')->length);
            $this->assertSame('Brand identity sprint — Test Storefront', trim($xpath->evaluate('string(/html/head/title)')));
            $this->assertSame(1, $xpath->query('/html/head/link[@rel="canonical"]')->length);
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/meta[@property="og:url"]/@content)'));
            $this->assertSame('Brand identity sprint — Test Storefront', $xpath->evaluate('string(/html/head/meta[@name="twitter:title"]/@content)'));
            $this->assertSame(1, $xpath->query('/html/head/meta[@name="description"]')->length);
            $this->assertSame(1, $xpath->query('/html/head/meta[@name="twitter:card"]')->length);

            $schema = json_decode($xpath->evaluate('string(/html/head/script[@type="application/ld+json"])'), true, flags: JSON_THROW_ON_ERROR);
            $this->assertSame($canonical, $schema['url']);
            $cover = $service->cover;
            $expectedImage = app(\App\Core\Seo\CanonicalUrl::class)->platform('storage/link-images/'.$cover->file_name);
            $this->assertSame($expectedImage, $xpath->evaluate('string(/html/head/meta[@property="og:image"]/@content)'));
            $this->assertSame($expectedImage, $xpath->evaluate('string(/html/head/meta[@name="twitter:image"]/@content)'));
            $this->assertSame($expectedImage, $schema['image']);
        }
    }

    public function test_creator_title_cannot_break_out_of_json_ld(): void
    {
        [$store, $service] = $this->visibleService();
        $title = 'Guide </script><script data-seo-regression>alert(1)</script> & more';
        $service->update(['title' => $title]);
        ActiveWorkspace::clearCache();

        $response = $this->get("/{$store->back_half}/services/{$service->slug}?_escaped_fragment_=");

        $response->assertOk();
        $response->assertDontSee('<script data-seo-regression>', false);
        $schema = $this->decodeJsonLd($response->getContent());
        $this->assertSame($title, $schema['name']);
    }

    public function test_crawler_meta_description_has_no_html_tags(): void
    {
        [$store, $service] = $this->visibleService(
            '<p>Great <strong>identity</strong> work.</p>',
            shortDescription: null,
        );
        ActiveWorkspace::clearCache();

        $response = $this->get("/{$store->back_half}/services/{$service->slug}?_escaped_fragment_=");

        $response->assertOk();
        $response->assertSee('content="Great identity work."', false);
        $response->assertDontSee('&lt;p&gt;', false);
    }

    public function test_the_old_services_list_url_redirects_for_crawlers_too(): void
    {
        [$store, $service] = $this->visibleService();
        ActiveWorkspace::clearCache();

        // The list is a storefront tab, not an indexable page of its own, so
        // crawlers are sent to that tab instead of a page that no longer
        // exists.
        $this->get("/{$store->back_half}/services?_escaped_fragment_=")
            ->assertRedirect("/{$store->back_half}?section=services");
    }

    public function test_non_crawler_gets_spa_shell_not_prerender(): void
    {
        [$store, $service] = $this->visibleService();
        ActiveWorkspace::clearCache();

        $response = $this->get("/{$store->back_half}/services/{$service->slug}");

        $response->assertOk();
        $response->assertSee('og:title', false);
        $response->assertDontSee('<h1>Brand identity sprint</h1>', false);
    }

    private function decodeJsonLd(string $html): mixed
    {
        $matched = preg_match(
            '#<script type="application/ld\+json">(.*?)</script>#s',
            $html,
            $matches,
        );

        $this->assertSame(
            1,
            $matched,
            'Expected exactly one application/ld+json block in the prerendered page.',
        );

        $decoded = json_decode(trim($matches[1]), true);

        $this->assertSame(
            JSON_ERROR_NONE,
            json_last_error(),
            'The application/ld+json block must contain valid JSON: '.json_last_error_msg(),
        );

        return $decoded;
    }

    /**
     * @return array{Biolink, CreatorService}
     */
    private function visibleService(
        string $description = '<p>Brand work.</p>',
        string $status = 'published',
        ?string $shortDescription = 'A week-long identity sprint.',
    ): array {
        settings()->set('uploading.backends', [
            ['id' => 'local', 'name' => 'Local', 'type' => 'local', 'root' => ''],
        ]);

        $token = Str::lower(Str::random(12));

        $creator = User::query()->forceCreate([
            'name' => 'Creator '.$token,
            'username' => $token,
            'email' => "{$token}@example.test",
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);

        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);

        $store = Biolink::query()->create([
            'back_half' => Str::random(8),
            'name' => 'Test Storefront',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);

        $cover = FileEntry::query()->create([
            'name' => 'cover.jpg',
            'file_name' => Str::random(20).'.jpg',
            'file_size' => 2048,
            'mime' => 'image/jpeg',
            'extension' => 'jpg',
            'type' => 'image',
            'upload_type' => 'linkImages',
            'backend_id' => 'local',
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
            'public' => true,
        ]);

        $service = CreatorService::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'store_id' => $store->id,
            'title' => 'Brand identity sprint',
            'slug' => 'brand-identity-sprint',
            'short_description' => $shortDescription,
            'description' => $description,
            'currency' => 'ETB',
            'status' => $status,
            'cover_file_entry_id' => $cover->id,
        ]);

        return [$store, $service];
    }
}