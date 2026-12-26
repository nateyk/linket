<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $updated = DB::transaction(function (): bool {
            $setting = DB::table('settings')->where('name', 'landingPage')->lockForUpdate();
            $value = $setting->value('value');
            $page = is_string($value) ? json_decode($value) : null;
            $hero = $page->sections[0] ?? null;

            if (! $hero instanceof stdClass
                || ($hero->name ?? null) !== 'hero-split-with-screenshot'
                || ($hero->presentation ?? null) !== 'creator'
                || ($hero->showStorefrontPreview ?? false) !== true
                || ($hero->showcaseLayout ?? false) !== true
                || ($hero->title ?? null) !== 'Your storefront, built to sell'
                || property_exists($hero, 'showcaseImage')) {
                return false;
            }

            $hero->showcaseImage = (object) [
                'src' => '/linket-mela-storefront.png',
                'width' => 1920,
                'height' => 1298,
            ];
            $hero->imageAlt = 'Mela Studio storefront with its profile and three design products';

            $setting->update([
                'value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            ]);

            return true;
        });

        if ($updated) {
            Cache::forget('settings.public');
        }
    }

    public function down(): void
    {
        // Preserve subsequent homepage edits.
    }
};
