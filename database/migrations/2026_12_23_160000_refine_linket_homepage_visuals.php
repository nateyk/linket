<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        $row = DB::table('settings')->where('name', 'landingPage')->first();
        if (! $row) {
            return;
        }

        $page = json_decode($row->value, true);
        if (! is_array($page['sections'] ?? null)) {
            return;
        }

        $original = $page;
        $icons = [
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

        $art = [
            'Ebooks and guides' => ['src' => 'linket-category-ebooks.svg', 'width' => 1023, 'height' => 813],
            'Digital downloads' => ['src' => 'linket-category-downloads.svg', 'width' => 854, 'height' => 770],
            'Online courses' => ['src' => 'linket-category-courses.svg', 'width' => 1059, 'height' => 789],
            'Services' => ['src' => 'linket-category-services.svg', 'width' => 1161, 'height' => 712],
        ];

        foreach ($page['sections'] as &$section) {
            if (! isset($section['features']) || ! is_array($section['features'])) {
                continue;
            }
            foreach ($section['features'] as &$feature) {
                if (($section['presentation'] ?? null) === 'catalog'
                    && empty($feature['image']['src'])
                    && isset($art[$feature['title'] ?? ''])) {
                    $feature['image'] = $art[$feature['title']];
                }
                $replacement = $icons[$feature['title'] ?? ''] ?? null;
                if ($replacement && ($feature['icon'] ?? null) === $replacement[0]) {
                    $feature['icon'] = $replacement[1];
                }
            }
            unset($feature);
        }
        unset($section);

        if ($page !== $original) {
            DB::table('settings')->where('name', 'landingPage')->update([
                'value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            ]);
        }
    }

    public function down(): void
    {
        // Preserve subsequent changes made in the landing-page editor.
    }
};
