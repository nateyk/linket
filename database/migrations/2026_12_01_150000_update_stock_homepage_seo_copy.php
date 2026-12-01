<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const OLD_TITLE = 'Create your storefront. Sell what you make.';
    private const OLD_DESCRIPTION = 'Give your ebooks, digital downloads, courses, and services one home. Share your link and manage your creator business without coding.';

    public function up(): void
    {
        $row = DB::table('settings')->where('name', 'landingPage')->first();
        if (!$row) {
            return;
        }

        $page = json_decode($row->value, true);
        if (!is_array($page['sections'] ?? null)) {
            return;
        }

        $sections = array_map($this->upgradeHero(...), $page['sections']);
        if ($sections === $page['sections']) {
            return;
        }

        $page['sections'] = $sections;
        DB::table('settings')->where('name', 'landingPage')->where('value', $row->value)->update([
            'value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
        ]);
    }

    private function upgradeHero(mixed $section): mixed
    {
        if (!is_array($section)) {
            return $section;
        }

        if (($section['name'] ?? null) !== 'hero-split-with-screenshot'
            || ($section['presentation'] ?? null) !== 'creator') {
            return $section;
        }

        if (($section['title'] ?? null) !== self::OLD_TITLE
            || ($section['description'] ?? null) !== self::OLD_DESCRIPTION) {
            return $section;
        }

        $section['title'] = 'Sell digital products in Ethiopia';
        $section['description'] = 'Create your storefront for ebooks, digital downloads, courses and services. Share your link and manage your creator business without coding.';

        return $section;
    }

    public function down(): void
    {
        // Never overwrite editor-managed content on rollback.
    }
};
