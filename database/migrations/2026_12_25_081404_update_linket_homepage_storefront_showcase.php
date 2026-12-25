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
            $changed = false;
            $hero = $page->sections[0] ?? null;

            // Leave customized sections and explicit layout choices untouched.
            if ($hero instanceof stdClass
                && ($hero->name ?? null) === 'hero-split-with-screenshot'
                && ($hero->presentation ?? null) === 'creator'
                && ($hero->title ?? null) === 'Build a storefront for your digital business'
                && ! property_exists($hero, 'showStorefrontPreview')) {
                $hero->showStorefrontPreview = true;
                $changed = true;
            }

            foreach ($page->sections ?? [] as $section) {
                if ($section instanceof stdClass
                    && ($section->name ?? null) === 'feature-with-screenshot'
                    && ($section->presentation ?? null) === 'creator'
                    && ($section->mediaVariant ?? null) === 'browser'
                    && ($section->title ?? null) === 'Give your business a home online'
                    && ! property_exists($section, 'centeredLayout')) {
                    $section->centeredLayout = true;
                    $changed = true;
                }
            }

            if (! $changed) {
                return false;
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
        // Keep subsequent edits made in the homepage editor intact.
    }
};
