<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // Snapshots keep the migration independent of future default changes.
    private const PALETTES = [
        'light' => [
            '--be-background' => ['#F8FAFC', '#FAFAFA'],
            '--be-foreground' => ['#0B162C', '#171717'],
            '--be-card' => ['#FFFFFF', '#FFFFFF'],
            '--be-card-foreground' => ['#0B162C', '#171717'],
            '--be-popover' => ['#FFFFFF', '#FFFFFF'],
            '--be-popover-foreground' => ['#0B162C', '#171717'],
            '--be-primary' => ['#0047D4', '#2563EB'],
            '--be-primary-foreground' => ['#FFFFFF', '#FFFFFF'],
            '--be-secondary' => ['#E2E8F0', '#E5E5E5'],
            '--be-secondary-foreground' => ['#0B162C', '#171717'],
            '--be-muted' => ['#F8FAFC', '#F5F5F5'],
            '--be-muted-foreground' => ['#475569', '#525252'],
            '--be-accent' => ['#E2E8F0', '#F5F5F5'],
            '--be-accent-foreground' => ['#0B162C', '#171717'],
            '--be-destructive' => ['oklch(0.46 0.187 25.74)', 'oklch(0.46 0.187 25.74)'],
            '--be-border' => ['#E2E8F0', '#E5E5E5'],
            '--be-input' => ['#E2E8F0', '#E2E8F0'],
            '--be-sidebar' => ['#F8FAFC', '#FAFAFA'],
            '--be-sidebar-foreground' => ['#0B162C', '#171717'],
            '--be-sidebar-primary' => ['#0047D4', '#2563EB'],
            '--be-sidebar-primary-foreground' => ['#FFFFFF', '#FFFFFF'],
            '--be-sidebar-accent' => ['#E2E8F0', '#F0F0F0'],
            '--be-sidebar-accent-foreground' => ['#0B162C', '#171717'],
            '--be-sidebar-border' => ['#E2E8F0', '#E5E5E5'],
        ],
        'dark' => [
            '--be-background' => ['#0B162C', '#0A0A0A'],
            '--be-foreground' => ['#F8FAFC', '#FAFAFA'],
            '--be-card' => ['#16243B', '#171717'],
            '--be-card-foreground' => ['#F8FAFC', '#FAFAFA'],
            '--be-popover' => ['#16243B', '#202020'],
            '--be-popover-foreground' => ['#F8FAFC', '#FAFAFA'],
            '--be-primary' => ['#60A5FA', '#60A5FA'],
            '--be-primary-foreground' => ['#0B162C', '#0A0A0A'],
            '--be-secondary' => ['#243550', '#262626'],
            '--be-secondary-foreground' => ['#F8FAFC', '#FAFAFA'],
            '--be-muted' => ['#243550', '#202020'],
            '--be-muted-foreground' => ['#C1CDDD', '#A3A3A3'],
            '--be-accent' => ['#243550', '#303030'],
            '--be-accent-foreground' => ['#F8FAFC', '#FAFAFA'],
            '--be-destructive' => ['oklch(0.77 0.136 24.63)', 'oklch(0.77 0.136 24.63)'],
            '--be-border' => ['oklch(1 0 0 / 10%)', '#333333'],
            '--be-input' => ['oklch(1 0 0 / 15%)', 'oklch(1 0 0 / 15%)'],
            '--be-sidebar' => ['#0B162C', '#121212'],
            '--be-sidebar-foreground' => ['#F8FAFC', '#FAFAFA'],
            '--be-sidebar-primary' => ['#60A5FA', '#60A5FA'],
            '--be-sidebar-primary-foreground' => ['#0B162C', '#0A0A0A'],
            '--be-sidebar-accent' => ['#243550', '#262626'],
            '--be-sidebar-accent-foreground' => ['#F8FAFC', '#FAFAFA'],
            '--be-sidebar-border' => ['oklch(1 0 0 / 10%)', '#333333'],
        ],
    ];

    public function up(): void
    {
        if (!Schema::hasTable('css_themes')) {
            return;
        }

        $themes = DB::table('css_themes')
            ->where('type', 'site')
            ->where(fn ($query) => $query->where('default_light', true)->orWhere('default_dark', true))
            ->lazyById();

        foreach ($themes as $theme) {
            $this->updateDefaultTheme($theme);
        }
    }

    private function updateDefaultTheme(object $theme): void
    {
        $scheme = $theme->is_dark ? 'dark' : 'light';
        $defaultFlag = 'default_'.$scheme;
        if (!$theme->{$defaultFlag}) {
            return;
        }

        $values = json_decode($theme->values ?? '', true);
        if (!is_array($values)) {
            return;
        }

        $updated = $this->replaceStockColors($values, self::PALETTES[$scheme]);
        if ($updated === $values) {
            return;
        }

        DB::table('css_themes')->where('id', $theme->id)->where('values', $theme->values)->update([
            'values' => json_encode($updated, JSON_THROW_ON_ERROR),
            'updated_at' => now(),
        ]);
    }

    /**
     * @param  array<string, mixed>  $values
     * @param  array<string, array{string, string}>  $palette
     * @return array<string, mixed>
     */
    private function replaceStockColors(array $values, array $palette): array
    {
        $updated = $values;
        foreach (array_intersect_key($palette, $values) as $token => [$old, $new]) {
            if (!in_array($values[$token], [$old, $new], true)) {
                return $values;
            }

            $updated[$token] = $new;
        }

        return $updated;
    }

    public function down(): void
    {
        // Keep theme edits made after the upgrade.
    }
};
