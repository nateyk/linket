<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Support\\Facades\\DB;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration
{
    /**
     * Only replace the previous navy palette values. User-selected colors that
     * differ from those stock values remain untouched.
     *
     * @var array<string, array{string, string}>
     */
    private const LEGACY_DARK_COLORS = [
        '--be-background' => ['#0B1220', '#0A0A0A'],
        '--be-card' => ['#1B2A40', '#171717'],
        '--be-popover' => ['#22334A', '#202020'],
        '--be-primary-foreground' => ['#0B1220', '#0A0A0A'],
        '--be-secondary' => ['#293B54', '#262626'],
        '--be-muted' => ['#22334A', '#202020'],
        '--be-muted-foreground' => ['#C1CDDD', '#A3A3A3'],
        '--be-accent' => ['#334965', '#303030'],
        '--be-border' => ['#42546B', '#333333'],
        '--be-input' => ['#34465E', '#2D2D2D'],
        '--be-sidebar' => ['#101B2B', '#121212'],
        '--be-sidebar-primary-foreground' => ['#0B1220', '#0A0A0A'],
        '--be-sidebar-accent' => ['#293B54', '#262626'],
        '--be-sidebar-border' => ['#42546B', '#333333'],
    ];

    public function up(): void
    {
        if (!Schema::hasTable('css_themes')) {
            return;
        }

        DB::table('css_themes')
            ->where('type', 'site')
            ->where('default_dark', true)
            ->orderBy('id')
            ->get()
            ->each(function ($theme): void {
                $values = json_decode($theme->values ?? '', true);
                if (!is_array($values)) {
                    return;
                }

                $updated = $values;
                foreach (self::LEGACY_DARK_COLORS as $token => [$legacy, $charcoal]) {
                    if (($values[$token] ?? null) === $legacy) {
                        $updated[$token] = $charcoal;
                    }
                }

                if ($updated === $values) {
                    return;
                }

                DB::table('css_themes')
                    ->where('id', $theme->id)
                    ->where('values', $theme->values)
                    ->update([
                        'values' => json_encode($updated, JSON_THROW_ON_ERROR),
                        'updated_at' => now(),
                    ]);
            });
    }

    public function down(): void
    {
        // Keep the charcoal palette after rollback to avoid reintroducing navy surfaces.
    }
};
