<?php

use App\Core\Seo\CanonicalUrl;
use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Common\Core\AppUrl;
use Illuminate\Foundation\Testing\DatabaseTransactions;

uses(DatabaseTransactions::class);

beforeEach(function () {
    $this->withoutVite();
    $this->withSession(['_token' => 'test-token'])
        ->withHeader('Referer', config('app.url'))
        ->withHeader('X-CSRF-TOKEN', 'test-token');
    $this->category = BlogCategory::create([
        'name' => 'የሽያጭ መመሪያዎች',
        'slug' => 'seo-ethiopian-guides',
        'description' => 'የኢትዮጵያ ፈጣሪዎች መመሪያ',
    ]);
    for ($i = 1; $i <= 21; $i++) {
        BlogArticle::create([
            'blog_category_id' => $this->category->id,
            'title' => "Guide {$i}",
            'slug' => "seo-guide-{$i}",
            'excerpt' => "Guide excerpt {$i}",
            'body' => '<p>Public guide</p>',
            'meta_title' => "Search title {$i}",
            'meta_description' => "Search description {$i}",
            'status' => 'published',
            'published_at' => now()->subDays($i),
        ]);
    }
    foreach (['draft', 'future'] as $status) {
        BlogArticle::create([
            'blog_category_id' => $this->category->id,
            'title' => "Hidden {$status}",
            'slug' => "seo-hidden-{$status}",
            'body' => '<p>Hidden</p>',
            'status' => $status === 'draft' ? 'draft' : 'published',
            'published_at' => $status === 'draft' ? now()->subDay() : now()->addDay(),
        ]);
    }
});

function blogSearchHead(string $html): DOMXPath
{
    $document = new DOMDocument();
    $document->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NOERROR | LIBXML_NOWARNING | LIBXML_NONET);

    return new DOMXPath($document);
}

test('distinct blog and category pages have self canonicals and crawlable links', function () {
    $urls = app(CanonicalUrl::class);
    foreach (['blog', 'blog/categories/seo-ethiopian-guides'] as $path) {
        $response = $this->get('/'.$path.'?page=2', ['User-Agent' => 'Googlebot'])->assertOk();
        $head = blogSearchHead($response->getContent());
        expect($head->query('/html/head/title')->length)->toBe(1)
            ->and($head->evaluate('string(/html/head/title)'))->toContain('Page 2')
            ->and($head->evaluate('string(/html/head/link[@rel="canonical"]/@href)'))->toBe($urls->platform($path).'?page=2')
            ->and($head->evaluate('string(/html/head/meta[@property="og:url"]/@content)'))->toBe($urls->platform($path).'?page=2')
            ->and($head->query('//body//a[contains(@href, "seo-guide-")]')->length)->toBeGreaterThan(0);
        $response->assertDontSee('Hidden draft')->assertDontSee('Hidden future');
    }
});

test('search is noindex and preserves its query in pagination links', function () {
    $response = $this->get('/blog?search=Guide', ['User-Agent' => 'Googlebot'])->assertOk();
    $head = blogSearchHead($response->getContent());
    expect($head->evaluate('string(/html/head/meta[@name="robots"]/@content)'))->toContain('noindex')
        ->and($head->query('//body//a[contains(@href, "search=Guide") and contains(@href, "page=2")]')->length)->toBeGreaterThan(0);
});

test('out of range listings and unpublished articles return 404', function () {
    $outsideIndex = max(1, (int) ceil(BlogArticle::published()->count() / 20)) + 1;
    foreach (["/blog?page={$outsideIndex}", '/blog/categories/seo-ethiopian-guides?page=3', '/blog/seo-hidden-draft', '/blog/seo-hidden-future'] as $url) {
        $this->get($url, ['User-Agent' => 'Googlebot'])->assertNotFound();
    }
    $this->getJson("/api/v1/blog?page={$outsideIndex}")->assertNotFound();
    $this->getJson('/api/v1/blog/categories/seo-ethiopian-guides?page=3')->assertNotFound();
});

test('article and listing API metadata supports client navigation', function () {
    $urls = app(CanonicalUrl::class);
    $article = $this->getJson('/api/v1/blog/seo-guide-1')->assertOk()->json('seoTags');
    $head = blogSearchHead('<html><head>'.$article.'</head></html>');
    expect($head->evaluate('string(/html/head/link[@rel="canonical"]/@href)'))->toBe($urls->platform('blog/seo-guide-1'))
        ->and($head->evaluate('string(/html/head/title)'))->toContain('Search title 1')
        ->and($head->evaluate('string(/html/head/meta[@name="description"]/@content)'))->toBe('Search description 1')
        ->and($head->query('/html/head/script[@type="application/ld+json"]')->length)->toBe(1);
    $schema = json_decode($head->evaluate('string(/html/head/script[@type="application/ld+json"])'), true, flags: JSON_THROW_ON_ERROR);
    expect($schema['@context'])->toBe('https://schema.org')
        ->and($schema['@type'])->toBe('BlogPosting')
        ->and($schema['mainEntityOfPage']['@id'])->toBe($urls->platform('blog/seo-guide-1'));
    $listing = $this->getJson('/api/v1/blog?page=2')->assertOk()->json('seoTags');
    $head = blogSearchHead('<html><head>'.$listing.'</head></html>');
    expect($head->evaluate('string(/html/head/link[@rel="canonical"]/@href)'))->toBe($urls->platform('blog').'?page=2')
        ->and($head->query('/html/head/script[@type="application/ld+json"]')->length)->toBe(0);
    $category = $this->getJson('/api/v1/blog/categories/seo-ethiopian-guides?page=2')->assertOk()->json('seoTags');
    $head = blogSearchHead('<html><head>'.$category.'</head></html>');
    expect($head->evaluate('string(/html/head/link[@rel="canonical"]/@href)'))->toBe($urls->platform('blog/categories/seo-ethiopian-guides').'?page=2')
        ->and($head->evaluate('string(/html/head/title)'))->toContain('የሽያጭ መመሪያዎች');
});

test('article crawler and browser responses expose the same public head', function () {
    $url = app(CanonicalUrl::class)->platform('blog/seo-guide-1');
    foreach (['Googlebot', 'Mozilla/5.0'] as $agent) {
        $response = $this->get('/blog/seo-guide-1', ['User-Agent' => $agent])->assertOk();
        $head = blogSearchHead($response->getContent());
        expect($head->query('/html/head/title')->length)->toBe(1)
            ->and($head->query('/html/head/link[@rel="canonical"]')->length)->toBe(1)
            ->and($head->evaluate('string(/html/head/link[@rel="canonical"]/@href)'))->toBe($url)
            ->and($head->evaluate('string(/html/head/meta[@property="og:url"]/@content)'))->toBe($url)
            ->and($head->evaluate('string(/html/head/meta[@name="description"]/@content)'))->toBe('Search description 1');
    }
});

test('articles without a search description use their public text', function () {
    BlogArticle::where('slug', 'seo-guide-1')->update([
        'meta_description' => null,
        'excerpt' => null,
    ]);
    $html = $this->getJson('/api/v1/blog/seo-guide-1')->assertOk()->json('seoTags');
    $head = blogSearchHead('<html><head>'.$html.'</head></html>');
    expect($head->evaluate('string(/html/head/meta[@name="description"]/@content)'))->toBe('Public guide');
});

test('staging retains one persistent noindex on blog search', function () {
    app(AppUrl::class)->originalAppUrl = 'https://linket.agrigebeya.com';
    config(['app.url' => 'https://linket.agrigebeya.com']);
    $response = $this->get('https://linket.agrigebeya.com/blog?search=Guide')->assertOk();
    $head = blogSearchHead($response->getContent());
    expect($head->query('/html/head/meta[@name="robots"]')->length)->toBe(1)
        ->and($head->evaluate('string(/html/head/meta[@name="robots"]/@data-keep)'))->toBe('true')
        ->and($head->evaluate('string(/html/head/meta[@name="robots"]/@content)'))->toContain('noindex');
});
