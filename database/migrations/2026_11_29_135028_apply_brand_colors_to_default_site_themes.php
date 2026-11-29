<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const COLORS = [
        'light' => [
            '--be-background' => ['oklch(1 0 0)', '#F8FAFC'],
            '--be-foreground' => ['oklch(0.2478 0 0)', '#0B162C'],
            '--be-card' => ['oklch(1 0 0)', '#FFFFFF'],
            '--be-card-foreground' => ['oklch(0.2478 0 0)', '#0B162C'],
            '--be-popover' => ['oklch(1 0 0)', '#FFFFFF'],
            '--be-popover-foreground' => ['oklch(0.2478 0 0)', '#0B162C'],
            '--be-primary' => ['oklch(46% 0.214 259.815)', '#0047D4'],
            '--be-primary-foreground' => ['oklch(0.9911 0 190.05)', '#FFFFFF'],
            '--be-secondary' => ['oklch(0.967 0.001 286.375)', '#E2E8F0'],
            '--be-secondary-foreground' => ['oklch(0.21 0.006 285.885)', '#0B162C'],
            '--be-muted' => ['oklch(0.97 0 0)', '#F8FAFC'],
            '--be-muted-foreground' => ['oklch(0.556 0 0)', '#475569'],
            '--be-accent' => ['oklch(0.97 0 0)', '#E2E8F0'],
            '--be-accent-foreground' => ['oklch(0.205 0 0)', '#0B162C'],
            '--be-border' => ['oklch(0.922 0 0)', '#E2E8F0'],
            '--be-input' => ['oklch(0.922 0 0)', '#E2E8F0'],
            '--be-sidebar' => ['oklch(0.985 0 0)', '#F8FAFC'],
            '--be-sidebar-foreground' => ['oklch(0.145 0 0)', '#0B162C'],
            '--be-sidebar-primary' => ['oklch(0.546 0.245 262.881)', '#0047D4'],
            '--be-sidebar-primary-foreground' => ['oklch(0.97 0.014 254.604)', '#FFFFFF'],
            '--be-sidebar-accent' => ['oklch(0.94 0.001 286.37)', '#E2E8F0'],
            '--be-sidebar-accent-foreground' => ['oklch(0.2478 0 0)', '#0B162C'],
            '--be-sidebar-border' => ['oklch(0.922 0 0)', '#E2E8F0'],
        ],
        'dark' => [
            '--be-background' => ['oklch(0.145 0 0)', '#0B162C'],
            '--be-foreground' => ['oklch(0.985 0 0)', '#F8FAFC'],
            '--be-card' => ['oklch(0.205 0 0)', '#16243B'],
            '--be-card-foreground' => ['oklch(0.985 0 0)', '#F8FAFC'],
            '--be-popover' => ['oklch(0.205 0 0)', '#16243B'],
            '--be-popover-foreground' => ['oklch(0.985 0 0)', '#F8FAFC'],
            '--be-primary' => ['oklch(88.2% 0.059 254.128)', '#60A5FA'],
            '--be-primary-foreground' => ['oklch(0.2478 0 0)', '#0B162C'],
            '--be-secondary' => ['oklch(0.274 0.006 286.033)', '#243550'],
            '--be-secondary-foreground' => ['oklch(0.985 0 0)', '#F8FAFC'],
            '--be-muted' => ['oklch(0.269 0 0)', '#243550'],
            '--be-muted-foreground' => ['oklch(0.708 0 0)', '#C1CDDD'],
            '--be-accent' => ['oklch(0.269 0 0)', '#243550'],
            '--be-accent-foreground' => ['oklch(0.985 0 0)', '#F8FAFC'],
            '--be-sidebar' => ['oklch(0.145 0 0)', '#0B162C'],
            '--be-sidebar-foreground' => ['oklch(0.985 0 0)', '#F8FAFC'],
            '--be-sidebar-primary' => ['oklch(0.6204 0.195 253.83)', '#60A5FA'],
            '--be-sidebar-primary-foreground' => ['oklch(0.9911 0 190.05)', '#0B162C'],
            '--be-sidebar-accent' => ['oklch(0.230 0 0)', '#243550'],
            '--be-sidebar-accent-foreground' => ['oklch(0.985 0 0)', '#F8FAFC'],
        ],
    ];

    public function up(): void
    {
        if (!DB::getSchemaBuilder()->hasTable('css_themes')) {
            return;
        }

        foreach (DB::table('css_themes')->where('type', 'site')->get() as $theme) {
            $this->updateDefaultTheme($theme);
        }
    }

    private function updateDefaultTheme(object $theme): void
    {
        $scheme = $this->defaultScheme($theme);
        $values = json_decode($theme->values ?? '', true);
        if (!$scheme || !is_array($values)) {
            return;
        }

        $colors = self::COLORS[$scheme];
        if (!$this->matchesDefaultPalette($values, $colors)) {
            return;
        }

        $updated = $this->replaceDefaultColors($values, $colors);
        if ($updated === $values) {
            return;
        }

        DB::table('css_themes')->where('id', $theme->id)->update([
            'values' => json_encode($updated, JSON_THROW_ON_ERROR),
            'updated_at' => now(),
        ]);
    }

    private function defaultScheme(object $theme): ?string
    {
        if ($theme->is_dark) {
            return $theme->default_dark ? 'dark' : null;
        }

        return $theme->default_light ? 'light' : null;
    }

    private function matchesDefaultPalette(array $values, array $colors): bool
    {
        foreach ($colors as $key => [$old, $new]) {
            if (array_key_exists($key, $values) && !in_array($values[$key], [$old, $new], true)) {
                return false;
            }
        }

        return true;
    }

    private function replaceDefaultColors(array $values, array $colors): array
    {
        foreach ($colors as $key => [$old, $new]) {
            if (($values[$key] ?? null) === $old) {
                $values[$key] = $new;
            }
        }

        return $values;
    }

    public function down(): void
    {
        // Preserve any theme edits made after this data migration.
    }
};
