<?php

use Common\Pages\CustomPage;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $now = now();
        $pages = [];

        foreach (config('feature-pages') as $slug => $page) {
            $pages[] = [
                'slug' => CustomPage::FEATURE_SLUG_PREFIX.$slug,
                'type' => CustomPage::FEATURE_TYPE,
                'title' => $page['title'],
                'body' => view('seo.creator-feature-body', compact('page'))->render(),
                'workspace_id' => 0,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        DB::table('custom_pages')->insertOrIgnore($pages);
    }

    public function down(): void
    {
        // Feature pages can contain edits authored through the admin editor.
    }
};
