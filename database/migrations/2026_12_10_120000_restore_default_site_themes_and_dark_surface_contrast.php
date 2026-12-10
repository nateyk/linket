<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    // First value is the desired charcoal token; remaining values are stock navy or
    // pre-migration defaults that should normalize to it.
    private const DARK_PALETTE = [
        '--be-background' => ['#0A0A0A', '#0B1220'],
        '--be-foreground' => ['#FAFAFA'],
        '--be-card' => ['#171717', '#1B2A40'],
        '--be-card-foreground' => ['#FAFAFA'],
        '--be-popover' => ['#202020', '#22334A'],
        '--be-popover-foreground' => ['#FAFAFA'],
        '--be-primary' => ['#60A5FA'],
        '--be-primary-foreground' => ['#0A0A0A', '#0B1220'],
        '--be-secondary' => ['#262626', '#293B54'],
        '--be-secondary-foreground' => ['#FAFAFA'],
        '--be-muted' => ['#202020', '#22334A'],
        '--be-muted-foreground' => ['#A3A3A3', '#C1CDDD'],
        '--be-accent' => ['#303030', '#334965'],
        '--be-accent-foreground' => ['#FAFAFA'],
        '--be-border' => ['#333333', '#42546B'],
        '--be-input' => ['#2D2D2D', '#34465E', 'oklch(1 0 0 / 15%)'],
        '--be-sidebar' => ['#121212', '#101B2B'],
        '--be-sidebar-foreground' => ['#FAFAFA'],
        '--be-sidebar-primary' => ['#60A5FA'],
        '--be-sidebar-primary-foreground' => ['#0A0A0A', '#0B1220'],
        '--be-sidebar-accent' => ['#262626', '#293B54'],
        '--be-sidebar-accent-foreground' => ['#FAFAFA'],
        '--be-sidebar-border' => ['#333333', '#42546B'],
    ];
    public function up(): void
    {
        if (!Schema::hasTable('css_themes')) {
            return;
        }

        $this->createDefaultThemeIfMissing('light');
        $this->createDefaultThemeIfMissing('dark');
        $this->improveDefaultDarkThemeContrast();
    }

    private function createDefaultThemeIfMissing(string $scheme): void
    {
        $flag = 'default_'.$scheme;
        $exists = DB::table('css_themes')
            ->where('type', 'site')
            ->where($flag, true)
            ->exists();

        if ($exists) {
            return;
        }

        $values = config('themes.'.$scheme);
        if (!is_array($values) || $values === []) {
            return;
        }

        DB::table('css_themes')->insert([
            'name' => ucfirst($scheme),
            'is_dark' => $scheme === 'dark',
            'default_light' => $scheme === 'light',
            'default_dark' => $scheme === 'dark',
            'type' => 'site',
            'user_id' => Schema::hasTable('users')
                ? DB::table('users')->orderBy('id')->value('id')
                : null,
            'values' => json_encode($values, JSON_THROW_ON_ERROR),
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    private function improveDefaultDarkThemeContrast(): void
    {
        $themes = DB::table('css_themes')
            ->where('type', 'site')
            ->where('default_dark', true)
            ->get();

        foreach ($themes as $theme) {
            $values = json_decode($theme->values ?? '', true);
            if (!is_array($values)) {
                continue;
            }

            $updated = $this->replaceStockColors($values);
            if ($updated === $values) {
                continue;
            }

            DB::table('css_themes')
                ->where('id', $theme->id)
                ->where('values', $theme->values)
                ->update([
                    'values' => json_encode($updated, JSON_THROW_ON_ERROR),
                    'updated_at' => now(),
                ]);
        }
    }

    /**
     * @param  array<string, mixed>  $values
     * @return array<string, mixed>
     */
    private function replaceStockColors(array $values): array
    {
        $updated = $values;
        foreach (self::DARK_PALETTE as $token => $acceptedValues) {
            if (!array_key_exists($token, $values) || !in_array($values[$token], $acceptedValues, true)) {
                return $values;
            }

            $updated[$token] = $acceptedValues[0];
        }

        return $updated;
    }

    public function down(): void
    {
        // Keep default theme rows and palette changes after upgrade.
    }
};
