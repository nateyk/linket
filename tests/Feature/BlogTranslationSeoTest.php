<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use App\Core\SitemapGenerator;
use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Common\Core\Rendering\CrawlerDetector;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Tests\TestCase;

class BlogTranslationSeoTest extends TestCase
{
    use DatabaseTransactions;

    public function test_only_public_translations_are_linked_with_self_canonicals_and_metadata(): void
    {
        $category = BlogCategory::create(['name' => 'Guides '.Str::random(8)]);
        $key = 'guide-'.Str::lower(Str::random(12));
        $english = $this->article($category, $key, 'en', 'published');
        $amharic = $this->article($category, $key, 'am', 'draft');
        $urls = app(CanonicalUrl::class);
        $enUrl = $urls->platform('blog/'.$english->slug);
        $amUrl = $urls->platform('blog/'.$amharic->slug);

        $this->get('/blog/'.$english->slug)->assertOk()->assertDontSee($amUrl, false);
        $this->get('/blog/'.$amharic->slug)->assertNotFound();

        BlogArticle::withoutSyncingToSearch(fn () => $amharic->update(['status' => 'published', 'published_at' => now()->subDay()]));
        foreach ([[$english, $enUrl], [$amharic, $amUrl]] as [$article, $canonical]) {
            $response = $this->get('/blog/'.$article->slug)->assertOk();
            $html = $response->getContent();
            $this->assertStringContainsString('rel="canonical" href="'.$canonical.'"', $html);
            $this->assertStringContainsString('hreflang="en" href="'.$enUrl.'"', $html);
            $this->assertStringContainsString('hreflang="am" href="'.$amUrl.'"', $html);
            $this->assertStringContainsString('content="'.$article->meta_description.'"', $html);
            $this->assertStringContainsString('BreadcrumbList', $html);
            $this->assertStringContainsString('BlogPosting', $html);
        }

        $this->stateful()->getJson('/api/v1/blog/'.$english->slug)->assertOk()
            ->assertJsonCount(2, 'article.translations');

        app()->forgetInstance(CrawlerDetector::class);
        $crawler = $this->get('/blog/'.$amharic->slug, ['User-Agent' => 'Googlebot'])->assertOk();
        $crawler->assertSee('<html lang="am">', false)
            ->assertSee('hreflang="en" href="'.$enUrl.'"', false)
            ->assertSee('aria-current="page"', false);
    }

    public function test_draft_and_scheduled_articles_are_not_searchable(): void
    {
        $category = BlogCategory::create(['name' => 'Guides '.Str::random(8)]);
        $article = $this->article($category, 'guide-'.Str::lower(Str::random(12)), 'en', 'draft');
        $this->assertFalse($article->shouldBeSearchable());

        BlogArticle::withoutSyncingToSearch(fn () => $article->update(['status' => 'published', 'published_at' => now()->addDay()]));
        $this->assertFalse($article->shouldBeSearchable());
        BlogArticle::withoutSyncingToSearch(fn () => $article->update(['published_at' => now()->subDay()]));
        $this->assertTrue($article->shouldBeSearchable());
    }

    public function test_related_articles_exclude_drafts_and_other_languages_without_per_article_queries(): void
    {
        $category = BlogCategory::create(['name' => 'Guides '.Str::random(8)]);
        $key = 'guide-'.Str::lower(Str::random(12));
        $article = $this->article($category, $key, 'en', 'published');
        $this->article($category, $key, 'am', 'draft');
        for ($i = 0; $i < 5; $i++) {
            $this->article($category, 'guide-'.Str::lower(Str::random(12)), 'en', 'published');
        }
        $this->article($category, 'guide-'.Str::lower(Str::random(12)), 'am', 'published');

        DB::enableQueryLog();
        try {
            $response = $this->stateful()->getJson('/api/v1/blog/'.$article->slug)->assertOk();
            $queries = collect(DB::getQueryLog())->filter(fn ($query) => str_starts_with(strtolower($query['query']), 'select') && str_contains($query['query'], 'blog_articles'));
            $this->assertLessThanOrEqual(4, $queries->count());
            $this->assertCount(5, $response->json('relatedArticles'));
            $this->assertTrue(collect($response->json('relatedArticles'))->every(fn ($item) => $item['language'] === 'en' && $item['status'] === 'published'));
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }

    public function test_sitemap_contains_reciprocal_alternates_only_after_publication(): void
    {
        $category = BlogCategory::create(['name' => 'Guides '.Str::random(8)]);
        $key = 'guide-'.Str::lower(Str::random(12));
        $english = $this->article($category, $key, 'en', 'published');
        $amharic = $this->article($category, $key, 'am', 'draft');
        // The sitemap constructor sets a process-wide limit. Restore it for the test suite.
        $memoryLimit = ini_get('memory_limit');
        $generator = new class extends SitemapGenerator
        {
            public array $files = [];

            public function blogFiles(): array
            {
                $query = collect($this->getAppQueries())->first(fn ($query) => $query->getModel() instanceof BlogArticle);
                $this->createSitemapForResource($query, 'blog-articles');

                return $this->files;
            }

            protected function save(string $fileName)
            {
                $this->files[] = $this->currentXml."\n</urlset>";
                $this->currentXml = null;
                $this->currentLineCount = 0;
                $this->currentResourceSitemapCount++;
            }
        };
        ini_set('memory_limit', $memoryLimit);
        $xml = implode('', $generator->blogFiles());
        $this->assertStringNotContainsString('/blog/'.$amharic->slug, $xml);
        $this->assertStringNotContainsString('hreflang=', $xml);

        BlogArticle::withoutSyncingToSearch(fn () => $amharic->update(['status' => 'published', 'published_at' => now()->subDay()]));
        $generator->files = [];
        $xml = implode('', $generator->blogFiles());
        $document = simplexml_load_string($xml);
        $this->assertNotFalse($document);
        $urls = app(CanonicalUrl::class);
        foreach ([$english, $amharic] as $article) {
            $entry = null;
            foreach ($document->url as $candidate) {
                if ((string) $candidate->loc === $urls->platform('blog/'.$article->slug)) {
                    $entry = $candidate;
                    break;
                }
            }
            $this->assertNotNull($entry);
            $links = $entry->children('http://www.w3.org/1999/xhtml')->link;
            $this->assertCount(2, $links);
        }
    }

    public function test_translation_migration_rolls_back_on_an_isolated_connection(): void
    {
        $original = DB::getDefaultConnection();
        config(['database.connections.blog_migration_test' => ['driver' => 'sqlite', 'database' => ':memory:', 'prefix' => '']]);
        DB::setDefaultConnection('blog_migration_test');
        try {
            Schema::create('blog_articles', fn (Blueprint $table) => $table->id());
            $migration = require database_path('migrations/2026_12_21_000001_add_blog_article_translations.php');
            $migration->up();
            $this->assertTrue(Schema::hasColumns('blog_articles', ['language', 'translation_key']));
            $migration->down();
            $this->assertFalse(Schema::hasColumn('blog_articles', 'language'));
            $this->assertFalse(Schema::hasColumn('blog_articles', 'translation_key'));
        } finally {
            DB::purge('blog_migration_test');
            DB::setDefaultConnection($original);
        }
    }

    private function article(BlogCategory $category, string $key, string $language, string $status): BlogArticle
    {
        return BlogArticle::withoutSyncingToSearch(fn () => BlogArticle::create([
            'blog_category_id' => $category->id,
            'title' => $language === 'am' ? 'የሙከራ ጽሑፍ' : 'Test guide',
            'slug' => $key.'-'.$language,
            'language' => $language,
            'translation_key' => $key,
            'body' => '<p>Test content</p>',
            'meta_title' => 'Guide '.$language,
            'meta_description' => 'Description '.$language,
            'status' => $status,
            'published_at' => $status === 'published' ? now()->subDay() : null,
        ]));
    }

    private function stateful(): static
    {
        return $this->withSession(['_token' => 'test-csrf-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'test-csrf-token');
    }
}
