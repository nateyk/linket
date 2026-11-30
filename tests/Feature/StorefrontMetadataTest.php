<?php

namespace Tests\Feature;

use Common\Core\AppUrl;
use Tests\TestCase;

class StorefrontMetadataTest extends TestCase
{
    public function test_store_canonical_uses_assigned_domain_or_stable_default(): void
    {
        app(AppUrl::class)->originalAppUrl = 'https://linket.example.test';
        config(['app.url' => 'https://alias.example.test']);
        settings()->set('custom_domains.default_host', null);

        $resolver = app(\App\Core\Seo\CanonicalUrl::class);
        $store = ['back_half' => 'creator', 'domain_id' => null];
        $this->assertSame('https://linket.example.test/creator', $resolver->storefront($store));

        settings()->set('custom_domains.default_host', 'https://default.example.test/');
        $this->assertSame('https://default.example.test/creator', $resolver->storefront($store));
        $this->assertSame('https://default.example.test/creator', $resolver->storefront([
            ...$store, 'domain_id' => 0,
        ]));

        $this->assertSame('https://assigned.example.test/creator', $resolver->storefront([
            ...$store, 'domain_id' => 8, 'domain' => ['id' => 8, 'host' => 'https://assigned.example.test'],
        ]));
    }

    public function test_store_metadata_is_escaped_and_uses_the_assigned_domain(): void
    {
        $html = view('seo.biolink-page.seo-tags', ['data' => [
            'name' => 'Creator <script>alert(1)</script>',
            'description' => 'Notes & "guides"',
            'back_half' => 'creator',
            'domain_id' => 8,
            'domain' => ['id' => 8, 'host' => 'https://assigned.example.test'],
            'short_url' => 'https://alias.example.test/creator?preview=1',
        ]])->render();

        $this->assertSame(1, substr_count($html, '<title>'));
        $this->assertSame(1, substr_count($html, 'name="description"'));
        $this->assertSame(1, substr_count($html, 'rel="canonical"'));
        $this->assertSame(1, substr_count($html, 'name="twitter:card"'));
        $this->assertStringContainsString('https://assigned.example.test/creator', $html);
        $this->assertStringNotContainsString('alias.example.test', $html);
        $this->assertStringContainsString('Creator &lt;script&gt;alert(1)&lt;/script&gt;', $html);
        $this->assertStringContainsString('Notes &amp; &quot;guides&quot;', $html);
        $this->assertStringNotContainsString('<script>alert(1)</script>', $html);
    }
}
