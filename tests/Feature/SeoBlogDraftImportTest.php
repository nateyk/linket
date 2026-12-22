<?php

namespace Tests\Feature;

use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class SeoBlogDraftImportTest extends TestCase
{
    use DatabaseTransactions;

    public function test_bundled_drafts_are_paired_and_reimport_never_changes_existing_content(): void
    {
        $category = BlogCategory::create(['name' => 'Guides '.Str::random(8)]);
        $options = ['--category' => $category->slug];

        $this->artisan('blog:import-seo-drafts', [...$options, '--validate' => true])->assertSuccessful();
        $this->artisan('blog:import-seo-drafts', [...$options, '--dry-run' => true])->assertSuccessful();
        $this->assertSame(0, BlogArticle::where('blog_category_id', $category->id)->count());

        $this->artisan('blog:import-seo-drafts', $options)->assertSuccessful();
        $articles = BlogArticle::where('blog_category_id', $category->id)->get();
        $this->assertCount(10, $articles);
        $this->assertTrue($articles->every(fn ($article) => $article->status === 'draft' && $article->published_at === null));
        $this->assertCount(5, $articles->groupBy('translation_key'));
        $this->assertTrue($articles->groupBy('translation_key')->every(fn ($pair) => $pair->pluck('language')->sort()->values()->all() === ['am', 'en']));

        $article = $articles->first();
        BlogArticle::withoutSyncingToSearch(fn () => $article->update(['title' => 'Manually edited', 'status' => 'published', 'published_at' => now()->subDay()]));
        $this->artisan('blog:import-seo-drafts', $options)->assertSuccessful();
        $this->assertSame('Manually edited', $article->fresh()->title);
        $this->assertSame('published', $article->fresh()->status);
        $this->assertSame(10, BlogArticle::where('blog_category_id', $category->id)->count());
    }

    public function test_unknown_categories_and_invalid_files_do_not_write(): void
    {
        $category = BlogCategory::create(['name' => 'Guides '.Str::random(8)]);
        $this->artisan('blog:import-seo-drafts', ['--category' => 'missing-'.Str::random(8)])->assertFailed();
        $this->artisan('blog:import-seo-drafts', ['--category' => $category->name, '--english' => __FILE__])->assertFailed();
        $this->assertSame(0, BlogArticle::where('blog_category_id', $category->id)->count());
    }

    public function test_existing_slug_collision_is_skipped_without_rewriting_it(): void
    {
        $category = BlogCategory::create(['name' => 'Guides '.Str::random(8)]);
        $existing = BlogArticle::withoutSyncingToSearch(fn () => BlogArticle::create([
            'blog_category_id' => $category->id,
            'title' => 'An unrelated article',
            'slug' => 'digital-download-file-checklist',
            'body' => '<p>Original</p>',
            'status' => 'draft',
        ]));

        $this->artisan('blog:import-seo-drafts', ['--category' => $category->slug])->assertSuccessful();
        $this->assertSame('An unrelated article', $existing->fresh()->title);
        $this->assertNull($existing->fresh()->translation_key);
        $this->assertSame(10, BlogArticle::where('blog_category_id', $category->id)->count());
    }
}
