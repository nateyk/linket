<?php

namespace Common\Blog\Actions;

use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Illuminate\Support\Facades\DB;

class ImportSeoBlogDraft
{
    public function execute(array $record, BlogCategory $category, bool $preview): string
    {
        return DB::transaction(fn () => $this->import($record, $category, $preview));
    }

    private function import(array $record, BlogCategory $category, bool $preview): string
    {
        $row = $record['article'];
        $existing = BlogArticle::query()->where('slug', $row['slug'])
            ->orWhere(fn ($query) => $query->where('translation_key', $record['key'])->where('language', $record['language']))
            ->lockForUpdate()->first();
        if ($existing) {
            return 'skipped';
        }
        if ($preview) {
            return 'planned';
        }

        BlogArticle::withoutSyncingToSearch(fn () => BlogArticle::create([
            ...array_intersect_key($row, array_flip(['title', 'slug', 'excerpt', 'body', 'meta_title', 'meta_description'])),
            'blog_category_id' => $category->id,
            'language' => $record['language'],
            'translation_key' => $record['key'],
            'status' => 'draft',
            'published_at' => null,
        ]));

        return 'imported';
    }
}
