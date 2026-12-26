<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const STOCK_IMAGES = [
        'images/landing/creator-storefront.svg',
        'images/landing/creator-hero.svg',
        'images/landing/creator-checkout.svg',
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
        $section = $this->findStockJourney($page);

        if (! $section) {
            return false;
        }

        foreach ($section->features as $feature) {
            $feature->image = (object) [
                'src' => '/linket-mela-storefront.png',
                'width' => 1920,
                'height' => 1298,
            ];
        }

        $setting->update([
            'value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
        ]);

        return true;
    }

    private function findStockJourney(mixed $page): ?stdClass
    {
        foreach ($page->sections ?? [] as $section) {
            if ($this->isStockJourney($section)) {
                return $section;
            }
        }

        return null;
    }

    private function isStockJourney(mixed $section): bool
    {
        if (! $section instanceof stdClass || ! $this->hasStockJourneyMetadata($section)) {
            return false;
        }

        $features = $section->features ?? [];
        if (count($features) !== count(self::STOCK_IMAGES)) {
            return false;
        }

        return $this->hasStockJourneyImages($features);
    }

    private function hasStockJourneyMetadata(stdClass $section): bool
    {
        foreach ([
            'name' => 'features-grid',
            'presentation' => 'journey',
            'title' => 'From your first idea to your first sale',
        ] as $key => $expected) {
            if (($section->{$key} ?? null) !== $expected) {
                return false;
            }
        }

        return true;
    }

    private function hasStockJourneyImages(array $features): bool
    {
        foreach ($features as $index => $feature) {
            if (($feature->image->src ?? null) !== self::STOCK_IMAGES[$index]) {
                return false;
            }
        }

        return true;
    }

    public function down(): void
    {
        // Preserve subsequent homepage edits.
    }
};
