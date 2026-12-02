<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Header & navigation unification (audit fix #1): one label per
 * destination, used identically in the sidebar, bottom nav, page
 * title and browser title.
 *
 * Menu labels live in the settings table (row name='menus', JSON
 * blob); changing the defaults in default-settings.php alone does
 * not fix deployed installs, which keep their stored blob. Rewrite
 * the stored labels by action, mirroring the JSON-walk pattern of
 * 2026_10_10_000001_fix_items_menu_actions:
 *
 * - /dashboard            'Home'       -> 'Overview'
 * - /dashboard/stores     'Link in bio' -> 'My Store'
 * - /dashboard/withdrawals 'Payouts'    -> 'Withdrawals'
 *
 * Admin-customised menus whose items point at the same actions are
 * relabelled too — that is intended: the label belongs to the
 * destination, not to the menu that lists it.
 */
return new class extends Migration
{
    /**
     * @var array<string, array{from: string, to: string}>
     */
    private const LABEL_REWRITES = [
        '/dashboard' => ['from' => 'Home', 'to' => 'Overview'],
        '/dashboard/stores' => ['from' => 'Link in bio', 'to' => 'My Store'],
        '/dashboard/withdrawals' => ['from' => 'Payouts', 'to' => 'Withdrawals'],
    ];

    public function up(): void
    {
        $this->rewriteLabels(self::LABEL_REWRITES);

        // Menus are read through settings()->loadSettings(), which caches the
        // whole settings table under "settings.public" for 24h. Purge it so the
        // rewritten labels are served immediately instead of the stale blob.
        Cache::forget('settings.public');
    }

    public function down(): void
    {
        $reversed = [];
        foreach (self::LABEL_REWRITES as $action => $rewrite) {
            $reversed[$action] = ['from' => $rewrite['to'], 'to' => $rewrite['from']];
        }

        $this->rewriteLabels($reversed);

        Cache::forget('settings.public');
    }

    /**
     * @param array<string, array{from: string, to: string}> $rewrites
     */
    private function rewriteLabels(array $rewrites): void
    {
        $setting = DB::table('settings')->where('name', 'menus')->first();
        if (!$setting) {
            return;
        }

        $menus = json_decode($setting->value, true);
        if (!is_array($menus)) {
            return;
        }

        $changed = false;

        foreach ($menus as &$menu) {
            if (!isset($menu['items']) || !is_array($menu['items'])) {
                continue;
            }

            foreach ($menu['items'] as &$item) {
                $action = str_replace('\\/', '/', $item['action'] ?? '');
                $rewrite = $rewrites[$action] ?? null;
                if ($rewrite && ($item['label'] ?? null) === $rewrite['from']) {
                    $item['label'] = $rewrite['to'];
                    $changed = true;
                }
            }
            unset($item);
        }
        unset($menu);

        if ($changed) {
            DB::table('settings')
                ->where('name', 'menus')
                ->update(['value' => json_encode($menus)]);
        }
    }
};
