<?php

use Common\Settings\Themes\CssTheme;
use Illuminate\Foundation\Testing\DatabaseTransactions;

uses(DatabaseTransactions::class);

test('default site themes use the brand palette', function () {
    expect(config('themes.light.--be-primary'))->toBe('#2563EB')
        ->and(config('themes.light.--be-background'))->toBe('#FAFAFA')
        ->and(config('themes.light.--be-foreground'))->toBe('#171717')
        ->and(config('themes.light.--be-muted-foreground'))->toBe('#525252')
        ->and(config('themes.light.--be-border'))->toBe('#E5E5E5')
        ->and(config('themes.dark.--be-background'))->toBe('#0B1220')
        ->and(config('themes.dark.--be-primary'))->toBe('#60A5FA')
        ->and(config('themes.dark.--be-primary-foreground'))->toBe('#0B1220');
});

test('brand migration updates untouched default values and preserves custom themes', function () {
    $light = CssTheme::create([
        'name' => 'Brand migration test light', 'type' => 'site', 'default_light' => true,
        'values' => ['--be-primary' => 'oklch(46% 0.214 259.815)', '--be-background' => 'oklch(1 0 0)'],
    ]);
    $dark = CssTheme::create([
        'name' => 'Brand migration test dark', 'type' => 'site', 'is_dark' => true, 'default_dark' => true,
        'values' => ['--be-primary' => 'oklch(88.2% 0.059 254.128)', '--be-primary-foreground' => 'oklch(0.2478 0 0)', '--be-background' => 'oklch(0.145 0 0)'],
    ]);
    $custom = CssTheme::create([
        'name' => 'Brand migration test custom', 'type' => 'site',
        'values' => ['--be-primary' => 'oklch(46% 0.214 259.815)'],
    ]);
    $customDefault = CssTheme::create([
        'name' => 'Brand migration test customized default', 'type' => 'site', 'default_light' => true,
        'values' => ['--be-primary' => 'oklch(46% 0.214 259.815)', '--be-foreground' => '#123456'],
    ]);

    $migration = require database_path('migrations/2026_11_29_135028_apply_brand_colors_to_default_site_themes.php');
    $migration->up();
    $migration->up();

    expect($light->fresh()->values)->toMatchArray(['--be-primary' => '#0047D4', '--be-background' => '#F8FAFC'])
        ->and($dark->fresh()->values)->toMatchArray(['--be-primary' => '#60A5FA', '--be-primary-foreground' => '#0B162C', '--be-background' => '#0B162C'])
        ->and($custom->fresh()->values['--be-primary'])->toBe('oklch(46% 0.214 259.815)')
        ->and($customDefault->fresh()->values)->toBe(['--be-primary' => 'oklch(46% 0.214 259.815)', '--be-foreground' => '#123456']);
});

test('palette refinement upgrades stock theme colors and preserves custom palettes', function () {
    $oldColors = [
        '--be-background' => '#0B162C',
        '--be-card' => '#16243B',
        '--be-primary' => '#60A5FA',
        '--be-primary-foreground' => '#0B162C',
        '--be-radius-card' => '19px',
    ];
    $default = CssTheme::create([
        'name' => 'Palette refinement test default',
        'type' => 'site',
        'default_dark' => true,
        'is_dark' => true,
        'values' => $oldColors,
    ]);
    $customColors = [...$oldColors, '--be-card' => '#123456'];
    $custom = CssTheme::create([
        'name' => 'Palette refinement test custom',
        'type' => 'site',
        'default_dark' => true,
        'is_dark' => true,
        'values' => $customColors,
    ]);
    $nonDefault = CssTheme::create([
        'name' => 'Palette refinement test non-default',
        'type' => 'site',
        'is_dark' => true,
        'values' => $oldColors,
    ]);

    $migration = require database_path('migrations/2026_11_30_133809_refine_default_site_theme_palette.php');
    $migration->up();
    $migration->up();

    expect($default->fresh()->values)->toBe([
        '--be-background' => '#0A0A0A',
        '--be-card' => '#171717',
        '--be-primary' => '#60A5FA',
        '--be-primary-foreground' => '#0A0A0A',
        '--be-radius-card' => '19px',
    ])->and($custom->fresh()->values)->toBe($customColors)
        ->and($nonDefault->fresh()->values)->toBe($oldColors);
});
