<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const STOCK_TITLES = [
        'One link. Your entire creator business.',
        'Build a storefront for your digital business',
        'Create your storefront. Sell what you make.',
        'Sell digital products in Ethiopia',
    ];

    public function up(): void
    {
        if (DB::transaction($this->updateSettings(...))) {
            Cache::forget('settings.public');
        }
    }

    private function updateSettings(): bool
    {
        $setting = DB::table('settings')->where('name', 'landingPage')->lockForUpdate();
        $value = $setting->value('value');
        $page = is_string($value) ? json_decode($value) : null;
        $hero = $page->sections[0] ?? null;

        if (! $this->isLegacyStockHero($hero)) {
            return false;
        }

        $hero->showStorefrontPreview = true;
        $hero->showcaseLayout = true;
        $hero->title = 'Your storefront, built to sell';
        $hero->description = 'Sell digital products, teach courses, and offer services from your own storefront.';
        $hero->badge = 'Built for Ethiopia';

        $setting->update([
            'value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
        ]);

        return true;
    }

    private function isLegacyStockHero(mixed $hero): bool
    {
        return $hero instanceof stdClass
            && ($hero->name ?? null) === 'hero-split-with-screenshot'
            && ($hero->presentation ?? null) === 'creator'
            && ! property_exists($hero, 'showcaseLayout')
            && in_array($hero->title ?? null, self::STOCK_TITLES, true);
    }

    public function down(): void
    {
        // Preserve subsequent homepage edits.
    }
};
