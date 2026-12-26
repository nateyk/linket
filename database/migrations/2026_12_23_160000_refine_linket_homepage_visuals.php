<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const ICONS = [
        'Make it look like you' => ['brand', 'palette'],
        'Sell from your own page' => ['stores', 'storefront'],
        'Built for mobile' => ['insights', 'mobile'],
        'Ebooks and guides' => ['stores', 'ebook'],
        'Digital downloads' => ['links', 'download'],
        'Online courses' => ['date', 'course'],
        'Services' => ['settings', 'service'],
        'A better buying experience' => ['settings', 'payment'],
        'Automatic product delivery' => ['insights', 'delivery'],
        'Stay on top of your earnings' => ['stores', 'wallet'],
        'Storefront builder' => ['stores', 'storefront'],
        'Storefront sharing' => ['links', 'share-link'],
        'Payout accounts' => ['settings', 'wallet'],
        'Creator notifications' => ['date', 'notification'],
        'Your brand, your way' => ['brand', 'palette'],
    ];

    private const ART = [
        'Ebooks and guides' => ['src' => 'linket-category-ebooks.svg', 'width' => 1023, 'height' => 813],
        'Digital downloads' => ['src' => 'linket-category-downloads.svg', 'width' => 854, 'height' => 770],
        'Online courses' => ['src' => 'linket-category-courses.svg', 'width' => 1059, 'height' => 789],
        'Services' => ['src' => 'linket-category-services.svg', 'width' => 1161, 'height' => 712],
    ];

    public function up(): void
    {
        $row = DB::table('settings')->where('name', 'landingPage')->first();
        $page = json_decode($row->value ?? 'null', true);
        if (! is_array($page['sections'] ?? null)) {
            return;
        }

        $sections = array_map($this->updateSection(...), $page['sections']);
        if ($sections === $page['sections']) {
            return;
        }

        $page['sections'] = $sections;
        DB::table('settings')->where('name', 'landingPage')->update([
            'value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        ]);
    }

    private function updateSection(mixed $section): mixed
    {
        if (! is_array($section) || ! is_array($section['features'] ?? null)) {
            return $section;
        }

        $catalog = ($section['presentation'] ?? null) === 'catalog';
        $section['features'] = array_map(fn (mixed $feature) => $this->updateFeature($feature, $catalog), $section['features']);

        return $section;
    }

    private function updateFeature(mixed $feature, bool $catalog): mixed
    {
        if (! is_array($feature)) {
            return $feature;
        }

        $title = $feature['title'] ?? '';
        if ($catalog) {
            $feature = $this->addArtwork($feature, self::ART[$title] ?? null);
        }

        $icon = self::ICONS[$title] ?? null;
        if ($icon && ($feature['icon'] ?? null) === $icon[0]) {
            $feature['icon'] = $icon[1];
        }

        return $feature;
    }

    private function addArtwork(array $feature, ?array $art): array
    {
        if (! $art) {
            return $feature;
        }

        if (empty($feature['image']['src'])) {
            $feature['image'] = $art;
        }

        return $feature;
    }

    public function down(): void
    {
        // Preserve subsequent changes made in the landing-page editor.
    }
};
