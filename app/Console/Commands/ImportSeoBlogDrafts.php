<?php

namespace App\Console\Commands;

use Common\Blog\Actions\ImportSeoBlogDraft;
use Common\Blog\Actions\ReadSeoBlogDrafts;
use Common\Blog\Models\BlogCategory;
use Illuminate\Console\Command;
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
        $category = $this->resolveCategory();
        if (!$category) {
            return self::FAILURE;
        }

        [$records, $errors] = app(ReadSeoBlogDrafts::class)->execute([
            'en' => $this->option('english') ?: database_path('seeders/data/seo-blog-drafts.json'),
            'am' => $this->option('amharic') ?: database_path('seeders/data/seo-blog-drafts-am.json'),
        ]);
        if ($errors) {
            foreach ($errors as $error) {
                $this->error($error);
            }
            $this->line('Imported: 0, skipped: 0, failed: '.count($errors).'. No changes made.');

            return self::FAILURE;
        }

        return $this->importRecords($records, $category);
    }

    private function resolveCategory(): ?BlogCategory
    {
        $selector = trim((string) $this->option('category'));
        $categories = BlogCategory::query()->where('slug', $selector)->orWhere('name', $selector)->get();
        if ($selector === '' || $categories->count() !== 1) {
            $this->error('Select exactly one existing category by slug or name.');

            return null;
        }

        return $categories->first();
    }

    private function importRecords(array $records, BlogCategory $category): int
    {
        $counts = ['imported' => 0, 'planned' => 0, 'skipped' => 0, 'failed' => 0];
        $preview = $this->option('dry-run') || $this->option('validate');
        $importer = app(ImportSeoBlogDraft::class);
        foreach ($records as $record) {
            try {
                $result = $importer->execute($record, $category, $preview);
            } catch (Throwable) {
                $result = 'failed';
            }
            $counts[$result]++;
            $this->line($result.': '.$record['article']['slug']);
        }

        $label = $preview ? 'Would import' : 'Imported';
        $total = $counts['imported'] + $counts['planned'];
        $this->line("{$label}: {$total}, skipped: {$counts['skipped']}, failed: {$counts['failed']}.");

        return $counts['failed'] ? self::FAILURE : self::SUCCESS;
    }
}
