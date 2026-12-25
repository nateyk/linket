<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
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
                || ($hero->title ?? null) !== 'Build a storefront for your digital business'
                || property_exists($hero, 'showcaseLayout')) {
                return false;
            }

            $hero->showcaseLayout = true;
            $hero->title = 'Your storefront, built to sell';
            if (($hero->description ?? null) === 'Sell digital products, teach online courses, and offer services from your own storefront. Set up your shop without code and share it wherever your customers are.') {
                $hero->description = 'Sell digital products, teach courses, and offer services from your own storefront.';
            }
            $setting->update(['value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);

            return true;
        });

        if ($updated) {
            Cache::forget('settings.public');
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Preserve subsequent homepage edits.
    }
};
