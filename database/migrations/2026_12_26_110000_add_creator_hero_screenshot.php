<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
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

        if (! $this->isEligibleHero($hero)) {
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
    }

    private function isEligibleHero(mixed $hero): bool
    {
        if (! $hero instanceof stdClass) {
            return false;
        }

        foreach ([
            'name' => 'hero-split-with-screenshot',
            'presentation' => 'creator',
            'showStorefrontPreview' => true,
            'showcaseLayout' => true,
            'title' => 'Your storefront, built to sell',
        ] as $key => $expected) {
            if (($hero->{$key} ?? null) !== $expected) {
                return false;
            }
        }

        return ! property_exists($hero, 'showcaseImage');
    }

    public function down(): void
    {
        // Preserve subsequent homepage edits.
    }
};
