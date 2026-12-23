<?php

namespace Tests\Feature;

use Common\Core\AppUrl;
use Tests\TestCase;

class PlatformMetadataTest extends TestCase
{
    public function test_platform_canonical_uses_original_origin_instead_of_dynamic_host(): void
    {
        $appUrl = app(AppUrl::class);
        $appUrl->originalAppUrl = 'https://linket.example.test/install/';
        $appUrl->matchedCustomDomain = (object) ['host' => 'creator.example.test'];
        config(['app.url' => 'https://creator.example.test']);

        $html = view('seo.blog-index.seo-tags', [
            'title' => 'Creator tips',
            'description' => 'Learn & grow',
        ])->render();

        $this->assertStringContainsString('rel="canonical" href="https://linket.example.test/install/blog"', $html);
        $this->assertStringContainsString('property="og:url" content="https://linket.example.test/install/blog"', $html);
        $this->assertStringNotContainsString('rel="canonical" href="https://creator.example.test', $html);

        $home = view('seo.landing-page.seo-tags')->render();
        $this->assertStringContainsString('rel="canonical" href="https://linket.example.test/install"', $home);
    }

    public function test_blog_metadata_has_single_escaped_and_consistent_tags(): void
    {
        settings()->set('branding.site_name', 'Linket');
        settings()->set('branding.social_image', 'storage/share.png');

        $html = view('seo.blog-category.seo-tags', [
            'category' => [
                'name' => 'Notes <script>alert(1)</script>',
                'slug' => 'notes',
                'description' => 'A "quote" & a <tag>',
            ],
        ])->render();

        $this->assertSame(1, substr_count($html, '<title>'));
        $this->assertSame(1, substr_count($html, 'name="description"'));
        $this->assertSame(1, substr_count($html, 'rel="canonical"'));
        $this->assertSame(1, substr_count($html, 'name="twitter:card"'));
        $this->assertSame(1, substr_count($html, 'property="og:title"'));
        $this->assertSame(1, substr_count($html, 'name="twitter:title"'));
        $this->assertStringContainsString('<title>Notes &lt;script&gt;alert(1)&lt;/script&gt; - Linket</title>', $html);
        $this->assertStringContainsString('content="A &quot;quote&quot; &amp; a &lt;tag&gt;"', $html);
        $this->assertStringNotContainsString('<script>alert(1)</script>', $html);
        $this->assertStringContainsString('name="twitter:card" content="summary_large_image"', $html);
        $this->assertStringContainsString('/blog/categories/notes"', $html);
    }

    public function test_blog_article_schema_uses_the_same_canonical_as_the_head(): void
    {
        app(AppUrl::class)->originalAppUrl = 'https://linket.example.test';
        settings()->set('branding.social_image', null);

        $html = view('seo.blog-article.seo-tags', [
            'article' => [
                'title' => 'Creator guide',
                'slug' => 'creator-guide',
                'excerpt' => 'A guide to selling.',
                'created_at' => '2026-11-01',
                'updated_at' => '2026-11-02',
                'reading_time_minutes' => 2,
            ],
        ])->render();

        $canonical = 'https://linket.example.test/blog/creator-guide';
        $this->assertStringContainsString('rel="canonical" href="'.$canonical.'"', $html);
        $this->assertStringContainsString('property="og:url" content="'.$canonical.'"', $html);
        $this->assertSame(1, substr_count($html, 'name="twitter:card"'));
        $fallback = 'https://linket.example.test/blog-social-preview.png';
        $this->assertStringContainsString('name="twitter:card" content="summary_large_image"', $html);
        $this->assertStringContainsString('name="twitter:image" content="'.$fallback.'"', $html);
        $this->assertStringContainsString('property="og:image" content="'.$fallback.'"', $html);

        $this->assertSame(1, preg_match('~<script type="application/ld\+json">\s*(.*?)\s*</script>~s', $html, $matches));
        $schema = json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame($canonical, $schema['mainEntityOfPage']['@id']);
        $this->assertSame($fallback, $schema['image']);
    }
}
