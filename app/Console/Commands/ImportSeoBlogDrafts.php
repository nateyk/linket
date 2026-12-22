<?php

namespace App\Console\Commands;

use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use JsonException;
use Throwable;

class ImportSeoBlogDrafts extends Command
{
    protected $signature = 'blog:import-seo-drafts
        {--category=creator-guides : Existing category slug or name}
        {--english= : English JSON file, defaults to the bundled drafts}
        {--amharic= : Amharic JSON file, defaults to the bundled drafts}
        {--dry-run : Preview changes without writing}
        {--validate : Validate input and existing records without writing}';

    protected $description = 'Import paired editorial blog drafts without changing existing articles';

    public function handle(): int
    {
        $selector = trim((string) $this->option('category'));
        $categories = BlogCategory::query()->where('slug', $selector)->orWhere('name', $selector)->get();
        if ($selector === '' || $categories->count() !== 1) {
            $this->error('Select exactly one existing category by slug or name.');

            return self::FAILURE;
        }

        $records = [];
        $failed = 0;
        $seenSlugs = [];
        $seenPairs = [];
        foreach (['en' => 'english', 'am' => 'amharic'] as $language => $option) {
            $path = $this->option($option) ?: database_path('seeders/data/seo-blog-drafts'.($language === 'am' ? '-am' : '').'.json');
            try {
                $contents = is_file($path) && is_readable($path) ? file_get_contents($path) : false;
                $rows = $contents === false ? null : json_decode($contents, true, 512, JSON_THROW_ON_ERROR);
            } catch (JsonException) {
                $rows = null;
            }
            if (!is_array($rows) || !array_is_list($rows) || $rows === []) {
                $this->error("Invalid or empty {$language} JSON file.");
                $failed++;

                continue;
            }

            foreach ($rows as $index => $row) {
                $validator = Validator::make(is_array($row) ? $row : [], [
                    'title' => ['required', 'string', 'max:255'],
                    'slug' => ['required', 'string', 'max:191', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/'],
                    'excerpt' => ['required', 'string'],
                    'body' => ['required', 'string'],
                    'meta_title' => ['required', 'string', 'max:255'],
                    'meta_description' => ['required', 'string', 'max:255'],
                    'status' => ['required', 'in:draft'],
                    'published_at' => ['nullable'],
                ]);
                $slug = is_array($row) ? ($row['slug'] ?? '') : '';
                $key = $language === 'am' && is_string($slug) && str_ends_with($slug, '-am') ? substr($slug, 0, -3) : $slug;
                if ($validator->fails() || !is_array($row) || ($row['published_at'] ?? null) !== null || !is_string($key) || $key === '' || ($language === 'am' && !str_ends_with($slug, '-am'))) {
                    $this->error("Invalid {$language} record ".($index + 1).'.');
                    $failed++;

                    continue;
                }
                if (isset($seenSlugs[$slug]) || isset($seenPairs[$key][$language])) {
                    $this->error("Duplicate input slug or translation: {$slug}.");
                    $failed++;

                    continue;
                }
                $seenSlugs[$slug] = true;
                $seenPairs[$key][$language] = true;
                $records[] = [$row, $language, $key];
            }
        }

        foreach ($seenPairs as $key => $languages) {
            if (!isset($languages['en'])) {
                $this->error("Missing English source for {$key}.");
                $failed++;
            }
        }
        if ($failed) {
            $this->line("Imported: 0, skipped: 0, failed: {$failed}. No changes made.");

            return self::FAILURE;
        }

        $imported = 0;
        $skipped = 0;
        $preview = $this->option('dry-run') || $this->option('validate');
        foreach ($records as [$row, $language, $key]) {
            try {
                $result = DB::transaction(function () use ($row, $language, $key, $categories, $preview) {
                    $existing = BlogArticle::query()->where('slug', $row['slug'])
                        ->orWhere(fn ($query) => $query->where('translation_key', $key)->where('language', $language))
                        ->lockForUpdate()->first();
                    if ($existing) {
                        return 'skipped';
                    }
                    if ($preview) {
                        return 'planned';
                    }

                    BlogArticle::withoutSyncingToSearch(fn () => BlogArticle::create([
                        ...array_intersect_key($row, array_flip(['title', 'slug', 'excerpt', 'body', 'meta_title', 'meta_description'])),
                        'blog_category_id' => $categories->first()->id,
                        'language' => $language,
                        'translation_key' => $key,
                        'status' => 'draft',
                        'published_at' => null,
                    ]));

                    return 'imported';
                });
                $this->line("{$result}: {$row['slug']}");
                $result === 'skipped' ? $skipped++ : $imported++;
            } catch (Throwable) {
                $this->error("Failed to import {$row['slug']}; existing content was preserved.");
                $failed++;
            }
        }

        $label = $preview ? 'Would import' : 'Imported';
        $this->line("{$label}: {$imported}, skipped: {$skipped}, failed: {$failed}.");

        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
