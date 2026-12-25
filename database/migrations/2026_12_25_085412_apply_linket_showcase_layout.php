<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const OLD_DESCRIPTION = 'Sell digital products, teach online courses, and offer services from your own storefront. Set up your shop without code and share it wherever your customers are.';

    public function up(): void
    {
        $updated = DB::transaction($this->updateSettings(...));

        if ($updated) {
            Cache::forget('settings.public');
        }
    }

    private function updateSettings(): bool
    {
        $setting = DB::table('settings')->where('name', 'landingPage')->lockForUpdate();
        $value = $setting->value('value');
        $page = is_string($value) ? json_decode($value) : null;
        $hero = $page->sections[0] ?? null;
        if (! $this->isStockHero($hero)) {
            return false;
        }

        $hero->showcaseLayout = true;
        $hero->title = 'Your storefront, built to sell';
        if (($hero->description ?? null) === self::OLD_DESCRIPTION) {
            $hero->description = 'Sell digital products, teach courses, and offer services from your own storefront.';
        }

        $setting->update(['value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);

        return true;
    }

    private function isStockHero(mixed $hero): bool
    {
        if (! $this->isCreatorHero($hero)) {
            return false;
        }

        return ($hero->showStorefrontPreview ?? false) === true
            && ($hero->title ?? null) === 'Build a storefront for your digital business'
            && ! property_exists($hero, 'showcaseLayout');
    }

    private function isCreatorHero(mixed $hero): bool
    {
        return $hero instanceof stdClass
            && ($hero->name ?? null) === 'hero-split-with-screenshot'
            && ($hero->presentation ?? null) === 'creator';
    }

    public function down(): void
    {
        // Preserve subsequent homepage edits.
    }
};
