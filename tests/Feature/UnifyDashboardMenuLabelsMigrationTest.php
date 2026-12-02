<?php

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

uses(DatabaseTransactions::class);

function runUnifyDashboardMenuLabelsMigration(): object
{
    return require glob(
        database_path('migrations/*_unify_dashboard_menu_labels.php'),
    )[0];
}

function seedLegacyDashboardMenuLabels(): void
{
    $menus = [
        [
            'name' => 'Dashboard primary',
            'id' => 'a01',
            'positions' => ['dashboard-primary'],
            'items' => [
                ['type' => 'route', 'label' => 'Home', 'action' => '/dashboard', 'id' => 'dashboard-home'],
                ['type' => 'route', 'label' => 'Link in bio', 'action' => '/dashboard/stores', 'id' => 'dashboard-stores'],
                ['type' => 'route', 'label' => 'My Items', 'action' => '/dashboard/items', 'id' => 'digital-products-dashboard'],
                ['type' => 'route', 'label' => 'Payouts', 'action' => '/dashboard/withdrawals', 'id' => 'dashboard-withdrawals'],
            ],
        ],
        [
            'name' => 'Dashboard mobile',
            'id' => 'a03',
            'positions' => ['dashboard-mobile'],
            'items' => [
                ['type' => 'route', 'label' => 'Home', 'action' => '/dashboard', 'id' => 'dashboard-home-mobile'],
                ['type' => 'route', 'label' => 'My Items', 'action' => '/dashboard/items', 'id' => 'digital-products-mobile'],
                ['type' => 'route', 'label' => 'Payouts', 'action' => '/dashboard/withdrawals', 'id' => 'dashboard-withdrawals-mobile'],
            ],
        ],
        [
            'name' => 'Custom menu',
            'id' => 'user-custom-menu',
            'positions' => ['custom-sidebar'],
            'items' => [
                ['type' => 'route', 'label' => 'Home', 'action' => '/dashboard', 'id' => 'user-custom-home'],
            ],
        ],
        [
            'name' => 'Admin sidebar',
            'id' => 'a07',
            'positions' => ['admin-sidebar'],
            'items' => [
                ['type' => 'route', 'label' => 'Logs', 'action' => '/admin/logs', 'id' => 'admin-logs'],
            ],
        ],
    ];

    DB::table('settings')->updateOrInsert(
        ['name' => 'menus'],
        [
            'value' => json_encode($menus),
            'private' => false,
            'created_at' => now(),
            'updated_at' => now(),
        ],
    );
}

function storedMenuLabels(): array
{
    $menus = json_decode(
        DB::table('settings')->where('name', 'menus')->value('value'),
        true,
    );

    return collect($menus)
        ->flatMap(fn ($menu) => collect($menu['items'] ?? []))
        ->mapWithKeys(fn ($item) => [$item['action'] => $item['label']])
        ->all();
}

function menuLabelsByPosition(string $position): array
{
    $menus = json_decode(
        DB::table('settings')->where('name', 'menus')->value('value'),
        true,
    );

    $menu = collect($menus)->firstWhere('positions.0', $position);

    return collect($menu['items'] ?? [])
        ->mapWithKeys(fn ($item) => [$item['action'] => $item['label']])
        ->all();
}

test('menu migration rewrites dashboard labels to the canonical names across desktop, mobile and custom menus', function () {
    seedLegacyDashboardMenuLabels();

    runUnifyDashboardMenuLabelsMigration()->up();

    $labels = storedMenuLabels();
    expect($labels)->not->toContain('Home');
    expect($labels)->not->toContain('Payouts');
    expect($labels)->not->toContain('Link in bio');

    // desktop and mobile menus each carry the new labels
    $desktop = menuLabelsByPosition('dashboard-primary');
    expect($desktop['/dashboard'])->toBe('Overview');
    expect($desktop['/dashboard/stores'])->toBe('My Store');
    expect($desktop['/dashboard/withdrawals'])->toBe('Withdrawals');
    $mobile = menuLabelsByPosition('dashboard-mobile');
    expect($mobile['/dashboard'])->toBe('Overview');
    expect($mobile['/dashboard/withdrawals'])->toBe('Withdrawals');

    // the user-created custom menu is relabelled too — the label belongs
    // to the destination, not to the menu that lists it
    $custom = menuLabelsByPosition('custom-sidebar');
    expect($custom['/dashboard'])->toBe('Overview');

    // untouched items survive the rewrite
    expect($desktop['/dashboard/items'])->toBe('My Items');
    $admin = menuLabelsByPosition('admin-sidebar');
    expect($admin['/admin/logs'])->toBe('Logs');
});

test('menu migration down restores the old dashboard labels symmetrically', function () {
    seedLegacyDashboardMenuLabels();
    $migration = runUnifyDashboardMenuLabelsMigration();

    $migration->up();
    $migration->down();

    $desktop = menuLabelsByPosition('dashboard-primary');
    expect($desktop['/dashboard'])->toBe('Home');
    expect($desktop['/dashboard/stores'])->toBe('Link in bio');
    expect($desktop['/dashboard/withdrawals'])->toBe('Payouts');
    $mobile = menuLabelsByPosition('dashboard-mobile');
    expect($mobile['/dashboard'])->toBe('Home');
    expect($mobile['/dashboard/withdrawals'])->toBe('Payouts');
});

test('menu migration is a no-op when the menus setting row is absent', function () {
    DB::table('settings')->where('name', 'menus')->delete();

    runUnifyDashboardMenuLabelsMigration()->up();

    expect(DB::table('settings')->where('name', 'menus')->exists())->toBeFalse();
});

test('menu migration purges the stale settings.public cache', function () {
    seedLegacyDashboardMenuLabels();

    // Simulate a warm 24h cache holding the pre-migration menus blob
    // (Settings::loadSettings caches the whole settings table under this key).
    $stale = collect(
        DB::table('settings')->pluck('value', 'name'),
    );
    $staleLabels = collect(
        json_decode($stale->get('menus'), true),
    )->flatMap(fn ($menu) => collect($menu['items'] ?? [])->pluck('label'));
    expect($staleLabels->all())->toContain('Home');
    Cache::set('settings.public', $stale, now()->addDay());

    runUnifyDashboardMenuLabelsMigration()->up();

    $fresh = Cache::get('settings.public');
    expect($fresh)->toBeNull();
});
