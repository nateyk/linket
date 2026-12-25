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
        if (! is_array($page->sections ?? null)) {
            return false;
        }

        $changed = $this->enableHero($page->sections[0] ?? null);
        foreach ($page->sections as $section) {
            $changed = $this->centerStorefront($section) || $changed;
        }

        if ($changed) {
            $setting->update(['value' => json_encode($page, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
        }

        return $changed;
    }

    private function isCreatorSection(mixed $section, string $name): bool
    {
        return $section instanceof stdClass
            && ($section->name ?? null) === $name
            && ($section->presentation ?? null) === 'creator';
    }

    private function enableHero(mixed $hero): bool
    {
        if (! $this->isCreatorSection($hero, 'hero-split-with-screenshot')) {
            return false;
        }

        if (($hero->title ?? null) !== 'Build a storefront for your digital business'
            || property_exists($hero, 'showStorefrontPreview')) {
            return false;
        }

        $hero->showStorefrontPreview = true;

        return true;
    }

    private function centerStorefront(mixed $section): bool
    {
        if (! $this->isCreatorSection($section, 'feature-with-screenshot')) {
            return false;
        }

        if (! $this->isUnconfiguredStorefront($section)) {
            return false;
        }

        $section->centeredLayout = true;

        return true;
    }

    private function isUnconfiguredStorefront(stdClass $section): bool
    {
        if (property_exists($section, 'centeredLayout')) {
            return false;
        }

        return ($section->mediaVariant ?? null) === 'browser'
            && ($section->title ?? null) === 'Give your business a home online';
    }

    public function down(): void
    {
        // Keep subsequent edits made in the homepage editor intact.
    }
};
