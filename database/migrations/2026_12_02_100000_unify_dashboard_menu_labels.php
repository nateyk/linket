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

        if ($this->rewriteMenuLabels($menus, $rewrites)) {
            DB::table('settings')
                ->where('name', 'menus')
                ->update(['value' => json_encode($menus)]);
        }
    }

    /**
     * @param array<int, mixed> $menus
     * @param array<string, array{from: string, to: string}> $rewrites
     */
    private function rewriteMenuLabels(array &$menus, array $rewrites): bool
    {
        $changed = false;

        foreach ($menus as &$menu) {
            if ($this->rewriteMenuItems($menu, $rewrites)) {
                $changed = true;
            }
        }
        unset($menu);

        return $changed;
    }

    /**
     * @param array<string, mixed> $menu
     * @param array<string, array{from: string, to: string}> $rewrites
     */
    private function rewriteMenuItems(array &$menu, array $rewrites): bool
    {
        if (!isset($menu['items']) || !is_array($menu['items'])) {
            return false;
        }

        $changed = false;

        foreach ($menu['items'] as &$item) {
            if ($this->rewriteMenuItem($item, $rewrites)) {
                $changed = true;
            }
        }
        unset($item);

        return $changed;
    }

    /**
     * @param array<string, mixed> $item
     * @param array<string, array{from: string, to: string}> $rewrites
     */
    private function rewriteMenuItem(array &$item, array $rewrites): bool
    {
        $rewrite = $rewrites[str_replace('\\/', '/', $item['action'] ?? '')] ?? null;
        if ($rewrite === null) {
            return false;
        }

        if (($item['label'] ?? null) !== $rewrite['from']) {
            return false;
        }

        $item['label'] = $rewrite['to'];

        return true;
    }
};
