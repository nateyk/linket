<?php

namespace Tests\Feature;

use Common\Blog\BlogArticleCallToAction;
use Common\Blog\BlogArticlePresentation;
use Common\Blog\BlogArticleSeoImage;
use Common\Blog\BlogTextMetrics;
use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Common\Core\Rendering\CrawlerDetector;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class BlogReadingExperienceTest extends TestCase
{
    use DatabaseTransactions;

    public function test_ethiopic_and_english_words_determine_reading_time(): void
    {
        $text = '<p>'.str_repeat('ሰላም፡ዓለም ', 101).'</p>';
        $this->assertSame(202, BlogTextMetrics::wordCount($text));
        $this->assertSame(2, BlogTextMetrics::readingMinutes($text));

        $article = $this->article($text, 'am');
        $this->assertSame(2, $article->fresh()->reading_time_minutes);
    }

    public function test_long_articles_have_accessible_server_rendered_contents(): void
    {
        $body = '<p>'.str_repeat('sample ', 205).'</p><h2>Start</h2><p>Text</p><h3>Details</h3><h2>Finish</h2>';
        $reading = app(BlogArticlePresentation::class)->prepare($body, 'en');
        $this->assertTrue($reading['showContents']);
        $this->assertSame(['section-1', 'section-2', 'section-3'], array_column($reading['headings'], 'id'));
        $this->assertStringContainsString('aria-label="Link to Details"', $reading['html']);

        $article = $this->article($body, 'en');
        app()->forgetInstance(CrawlerDetector::class);
        $this->get('/blog/'.$article->slug, ['User-Agent' => 'Googlebot'])->assertOk()
            ->assertSee('aria-label="Table of contents"', false)
            ->assertSee('/blog/'.$article->slug.'#section-2', false)
            ->assertSee('id="section-2"', false)
            ->assertSee('BlogPosting', false)
            ->assertSee('BreadcrumbList', false)
            ->assertSee('property="og:image"', false)
            ->assertSee('property="article:published_time"', false);
    }

    public function test_short_articles_omit_the_contents_but_keep_heading_anchors(): void
    {
        $reading = app(BlogArticlePresentation::class)->prepare('<h2>Short</h2><p>Text</p>', 'am');
        $this->assertFalse($reading['showContents']);
        $this->assertSame(1, $reading['minutes']);
        $this->assertStringContainsString('href="#section-1"', $reading['html']);
    }

    public function test_social_image_prefers_the_article_cover(): void
    {
        $this->assertSame('https://example.com/cover.png', app(BlogArticleSeoImage::class)->resolve('https://example.com/cover.png'));
        $this->assertStringStartsWith('http', app(BlogArticleSeoImage::class)->resolve(null));
        $this->assertStringStartsWith('http', app(BlogArticleSeoImage::class)->resolve('javascript:alert(1)'));
    }

    public function test_editorial_calls_to_action_are_localized_for_both_slugs(): void
    {
        $features = [
            'digital-download-file-checklist' => '/features/downloads',
            'online-course-lesson-planning' => '/features/courses',
            'linket-chapa-order-status' => '/features/creator-payments',
            'link-in-bio-storefront-mobile-checklist' => '/features/storefront-builder',
            'ebook-pricing-worksheet-ethiopia' => '/features/downloads',
        ];
        foreach ($features as $slug => $path) {
            $english = BlogArticleCallToAction::forArticle($slug, 'en');
            $amharic = BlogArticleCallToAction::forArticle($slug.'-am', 'am');
            $this->assertSame($path, $english['path']);
            $this->assertSame($path, $amharic['path']);
            $this->assertNotSame($english['label'], $amharic['label']);
        }
        $this->assertSame('/pricing', BlogArticleCallToAction::forArticle('other-guide', 'en')['path']);
    }

    private function article(string $body, string $language): BlogArticle
    {
        $category = BlogCategory::create(['name' => 'Reading QA '.Str::random(8)]);

        return BlogArticle::withoutSyncingToSearch(fn () => BlogArticle::create([
            'blog_category_id' => $category->id,
            'title' => 'Reading QA',
            'slug' => 'reading-test-'.Str::lower(Str::random(12)),
            'language' => $language,
            'body' => $body,
            'status' => 'published',
            'published_at' => now()->subDay(),
        ]));
    }
}
