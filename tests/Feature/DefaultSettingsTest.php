<?php

it('default menus point to stores', function(){
 $menus = json_decode((collect(require 'resources/defaults/default-settings.php')->firstWhere('name','menus')['value']), true);
 $primary = collect($menus)->firstWhere('positions.0','dashboard-primary');
 expect(collect($primary['items'])->pluck('action'))->toContain('/dashboard/stores');
});

it('default menus point product entries at the renamed items paths', function(){
 $menus = json_decode((collect(require 'resources/defaults/default-settings.php')->firstWhere('name','menus')['value']), true);
 $allActions = collect($menus)->flatMap(fn($m) => collect($m['items'] ?? [])->pluck('action'));
 expect($allActions)->toContain('/dashboard/items');
 expect($allActions)->toContain('/admin/items');
 expect($allActions)->not->toContain('/dashboard/my-products');
 expect($allActions)->not->toContain('/admin/digital-products');

 $allLabels = collect($menus)->flatMap(fn($m) => collect($m['items'] ?? [])->pluck('label'));
 expect($allLabels)->toContain('My Items');
 expect($allLabels)->toContain('Items');
 expect($allLabels)->not->toContain('My Products');
 expect($allLabels)->not->toContain('Digital Products');
});

it('default menus label the dashboard home Overview and withdrawals Withdrawals', function(){
 $menus = json_decode((collect(require 'resources/defaults/default-settings.php')->firstWhere('name','menus')['value']), true);

 $labelsByAction = function (string $position) use ($menus) {
   $menu = collect($menus)->firstWhere('positions.0', $position);
   return collect($menu['items'])->mapWithKeys(fn ($item) => [$item['action'] => $item['label']]);
 };

 $primary = $labelsByAction('dashboard-primary');
 expect($primary['/dashboard'])->toBe('Overview');
 expect($primary['/dashboard/stores'])->toBe('My Store');
 expect($primary['/dashboard/withdrawals'])->toBe('Withdrawals');

 $mobile = $labelsByAction('dashboard-mobile');
 expect($mobile['/dashboard'])->toBe('Overview');
 expect($mobile['/dashboard/withdrawals'])->toBe('Withdrawals');

 // no dashboard menu still uses the old destination names
 $allLabels = collect($menus)->flatMap(fn($m) => collect($m['items'] ?? [])->pluck('label'));
 expect($allLabels)->not->toContain('Home');
 expect($allLabels)->not->toContain('Payouts');
});

it('default settings copy stays under the em-dash saturation threshold', function(){
 // mirrors the detector's em-dash-overuse rule: it fires at 8 em-dashes in body copy
 $emDashes = collect(require 'resources/defaults/default-settings.php')
     ->pluck('value')
     ->sum(fn($value) => substr_count((string) $value, '—'));
 expect($emDashes)->toBeLessThan(8);
});
