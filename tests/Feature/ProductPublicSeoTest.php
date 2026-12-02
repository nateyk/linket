<?php

namespace Tests\Feature;

use App\Biolinks\Models\Biolink;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Common\Files\FileEntry;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProductPublicSeoTest extends TestCase
{
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_crawler_gets_prerendered_product_page(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        [$biolink, $product] = $this->visibleProduct();
        ActiveWorkspace::clearCache();

        $response = $this->get("/{$biolink->back_half}/products/{$product->id}?_escaped_fragment_=");

        $response->assertOk();
        $response->assertSee('<h1>Test Guide</h1>', false);
        $response->assertSee('rel="canonical"', false);
        $response->assertSee('twitter:title', false);
        $response->assertSee('application/ld+json', false);

        $schema = $this->decodeJsonLd($response->getContent());

        $this->assertIsArray($schema, 'The application/ld+json block must decode to an object.');
        $this->assertArrayHasKey(
            '@context',
            $schema,
            'The JSON-LD @context key must survive Blade compilation intact.',
        );
        $this->assertSame('https://schema.org', $schema['@context']);
        $this->assertSame('Product', $schema['@type']);
        $this->assertSame('Test Guide', $schema['name']);
        $this->assertArrayHasKey('offers', $schema);
        $this->assertSame('Offer', $schema['offers']['@type']);
        $this->assertSame('10.00', $schema['offers']['price']);
    }

    public function test_canonical_and_social_metadata_match_for_browser_and_crawler(): void
    {
        config(['services.chapa.secret' => 'platform-sec-test']);
        [$biolink, $product] = $this->visibleProduct();
        ActiveWorkspace::clearCache();
        $canonical = app(\App\Core\Seo\CanonicalUrl::class)->storefront([
            'back_half' => $biolink->back_half,
        ]).'/products/'.$product->id;

        foreach (['?utm_source=campaign', '?_escaped_fragment_=&utm_source=campaign'] as $query) {
            $html = $this->get("/{$biolink->back_half}/products/{$product->id}".$query)->assertOk()->getContent();
            $document = new \DOMDocument();
            $this->assertTrue($document->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET));
            $xpath = new \DOMXPath($document);

            $this->assertSame(1, $xpath->query('/html/head/title')->length);
            $this->assertSame('Test Guide - Test Storefront', trim($xpath->evaluate('string(/html/head/title)')));
            $this->assertSame(1, $xpath->query('/html/head/link[@rel="canonical"]')->length);
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/link[@rel="canonical"]/@href)'));
            $this->assertSame($canonical, $xpath->evaluate('string(/html/head/meta[@property="og:url"]/@content)'));
            $this->assertSame('Test Guide - Test Storefront', $xpath->evaluate('string(/html/head/meta[@name="twitter:title"]/@content)'));
            $this->assertSame(1, $xpath->query('/html/head/meta[@name="description"]')->length);
            $this->assertSame(1, $xpath->query('/html/head/meta[@name="twitter:card"]')->length);

            $schema = json_decode($xpath->evaluate('string(/html/head/script[@type="application/ld+json"])'), true, flags: JSON_THROW_ON_ERROR);
            $this->assertSame($canonical, $schema['url']);
            $this->assertSame($canonical, $schema['offers']['url']);
        }
    }

    public function test_blocked_checkout_has_no_offer_in_browser_or_crawler_metadata(): void
    {
        config(['services.chapa.secret' => '']);
        settings()->save(['billing.chapa.enable' => false]);
        [$biolink, $product] = $this->visibleProduct();
        ActiveWorkspace::clearCache();

        foreach (['', '?_escaped_fragment_='] as $query) {
            $response = $this->get("/{$biolink->back_half}/products/{$product->id}".$query);
            $response->assertOk();
            $schema = $this->decodeJsonLd($response->getContent());
            $this->assertSame('Product', $schema['@type']);
            $this->assertArrayNotHasKey('offers', $schema);
        }
    }

    public function test_product_sharing_fallback_is_identical_for_browser_and_crawler(): void
    {
        [$biolink, $product] = $this->visibleProduct();
        $biolink->update([
            'builder_mode' => 'creator_profile',
            'profile_config' => [
                'display_name' => 'Public Creator',
                'seo_image' => 'https://cdn.example.test/store-share.png',
            ],
        ]);
        ActiveWorkspace::clearCache();

        foreach (['', '?_escaped_fragment_='] as $query) {
            $html = $this->get("/{$biolink->back_half}/products/{$product->id}".$query)->assertOk()->getContent();
            $document = new \DOMDocument();
            $this->assertTrue($document->loadHTML($html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET));
            $xpath = new \DOMXPath($document);
            $this->assertSame('Test Guide - Public Creator', $xpath->evaluate('string(/html/head/title)'));
            $this->assertSame('https://cdn.example.test/store-share.png', $xpath->evaluate('string(/html/head/meta[@property="og:image"]/@content)'));
            $this->assertSame('https://cdn.example.test/store-share.png', $xpath->evaluate('string(/html/head/meta[@name="twitter:image"]/@content)'));
            $this->assertArrayNotHasKey('image', $this->decodeJsonLd($html));
        }
    }

    public function test_creator_title_cannot_break_out_of_json_ld(): void
    {
        [$biolink, $product] = $this->visibleProduct();
        $title = 'Guide </script><script data-seo-regression>alert(1)</script> & more';
        $product->update(['title' => $title]);
        ActiveWorkspace::clearCache();

        $response = $this->get("/{$biolink->back_half}/products/{$product->id}?_escaped_fragment_=");

        $response->assertOk();
        $response->assertDontSee('<script data-seo-regression>', false);
        $schema = $this->decodeJsonLd($response->getContent());
        $this->assertSame($title, $schema['name']);
    }

    public function test_crawler_meta_description_has_no_html_tags(): void
    {
        [$biolink, $product] = $this->visibleProduct('<p>Great <strong>guide</strong></p>');
        ActiveWorkspace::clearCache();

        $response = $this->get("/{$biolink->back_half}/products/{$product->id}?_escaped_fragment_=");

        $response->assertOk();
        $response->assertSee('content="Great guide"', false);
        $response->assertDontSee('&lt;p&gt;', false);
    }

    public function test_non_crawler_gets_spa_shell_not_prerender(): void
    {
        [$biolink, $product] = $this->visibleProduct();
        ActiveWorkspace::clearCache();

        $response = $this->get("/{$biolink->back_half}/products/{$product->id}");

        $response->assertOk();
        $response->assertSee('og:title', false);
        $response->assertDontSee('<h1>Test Guide</h1>', false);
    }

    public function test_order_confirmation_is_not_indexable_or_cacheable_for_crawlers(): void
    {
        [$biolink, $product] = $this->visibleProduct();
        $reference = 'lk-seo-'.Str::random(12);
        $order = \App\Storefront\Models\StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'biolink_id' => $biolink->id,
            'creator_id' => $product->user_id,
            'buyer_email' => 'buyer@example.test',
            'currency' => 'ETB',
            'gross_amount_cents' => 1000,
            'commission_bps' => 500,
            'platform_fee_percent' => 5,
            'platform_fee_cents' => 50,
            'creator_earnings_cents' => 950,
            'status' => 'paid',
            'chapa_tx_ref' => $reference,
        ]);
        ActiveWorkspace::clearCache();

        $url = "/{$biolink->back_half}/products/{$product->id}/orders/{$order->uuid}/success";
        $response = $this->get($url.'?tx_ref='.$reference.'&_escaped_fragment_=');

        $response->assertOk();
        $response->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $response->assertSee('<meta name="robots" content="noindex, nofollow"', false);
        $response->assertDontSee('<script type="application/ld+json">', false);
        $response->assertDontSee('<h1>Test Guide</h1>', false);
        $this->get($url.'?tx_ref=incorrect')->assertRedirect('/login');
        $this->getJson($url.'?tx_ref=incorrect')->assertForbidden();
    }

    public function test_draft_product_page_404s_for_crawlers(): void
    {
        [$biolink, $product] = $this->visibleProduct('<p>hi</p>', 'draft');
        ActiveWorkspace::clearCache();

        $this->get("/{$biolink->back_half}/products/{$product->id}?_escaped_fragment_=")->assertNotFound();
    }

    /**
     * Decode the first <script type="application/ld+json"> block of a response.
     *
     * @return mixed  whatever the JSON-LD block decodes to; callers assert on it.
     */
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
     * @return array{Biolink, DigitalProduct}
     */
    private function visibleProduct(string $description = '<p>hi</p>', string $status = 'approved'): array
    {
        $creator = $this->createCreator();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);

        $biolink = Biolink::query()->create([
            'back_half' => Str::random(8),
            'name' => 'Test Storefront',
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
        ]);

        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Test Guide',
            'description' => $description,
            'price_cents' => 1000,
            'currency' => 'ETB',
            'status' => $status,
            'approved_at' => $status === 'approved' ? now() : null,
            'type' => 'digital',
        ]);

        $file = FileEntry::query()->create([
            'name' => 'download.pdf',
            'file_name' => Str::random(20),
            'file_size' => 1024,
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'type' => 'file',
            'workspace_id' => $workspace->id,
            'owner_id' => $creator->id,
        ]);
        $product->files()->attach($file->id);
        $product->biolinks()->attach($biolink->id);

        return [$biolink, $product];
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
