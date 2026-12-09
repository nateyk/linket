<?php

use Common\Pages\CustomPage;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /** SHA-256 of the original seed title, a newline, and the trimmed Blade-rendered body. */
    private const LEGACY_SEED_HASHES = [
        'downloads' => 'ae141c1d5dc5914096188eba3a631f3a895c96acabe9f126301769b8e8c8af2a',
        'courses' => 'f69f4b5f55dcba35b2e145181b6f399ce478bb76eadb26b999b57edee02d991a',
        'services' => '65ecb93cef16ed52aedddfca43b4fe79b1ea08ae991f4d0cc61b2b236500bd0d',
        'storefront-builder' => 'b63c3b0913aa9531011efc183754ce6d7fae4f5e2abdaa67215e2f91997040ea',
        'creator-payments' => '26c46bce32b255a4400ee3ccd177d927413caf347e0bb64fee642aa55b50b516',
        'insights' => 'a9c09d96a16a9bd64184381fe6699bb4611ab095af922365bd2b6b57aa4a021a',
    ];

    public function up(): void
    {
        DB::transaction(function (): void {
            foreach (self::LEGACY_SEED_HASHES as $slug => $legacyHash) {
                $current = DB::table('custom_pages')
                    ->where('slug', CustomPage::FEATURE_SLUG_PREFIX.$slug)
                    ->where('type', CustomPage::FEATURE_TYPE)
                    ->where('workspace_id', 0)
                    ->whereNull('deleted_at')
                    ->lockForUpdate()
                    ->first(['id', 'title', 'body']);

                if (!$current) {
                    continue;
                }

                $body = str_replace("\r\n", "\n", trim($current->body ?? ''));
                if (hash('sha256', $current->title."\n".$body) !== $legacyHash) {
                    continue;
                }

                $page = config('feature-pages.'.$slug);
                DB::table('custom_pages')->where('id', $current->id)->update([
                    'title' => $page['title'],
                    'body' => view('seo.creator-feature-body', compact('page'))->render(),
                    'updated_at' => now(),
                ]);
            }
        });
    }

    public function down(): void
    {
        // The refreshed pages may have been edited since the migration ran.
    }
};
