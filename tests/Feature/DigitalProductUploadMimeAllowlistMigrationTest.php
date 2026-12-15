<?php

use App\Storefront\ProductFileFormats;
use Common\Settings\Models\Setting;
use Illuminate\Foundation\Testing\DatabaseTransactions;

uses(DatabaseTransactions::class);

test('legacy product upload defaults gain audio MIME types without replacing custom policies', function () {
    $savePolicy = static function (array $accept): void {
        Setting::query()->updateOrCreate(
            ['name' => 'uploading'],
            ['value' => [
                'types' => [
                    'digitalProductFiles' => [
                        'accept' => $accept,
                        'backends' => ['local-backend'],
                    ],
                ],
            ]],
        );
    };

    $migration = require database_path(
        'migrations/2026_12_15_000001_update_legacy_digital_product_upload_mime_allowlist.php',
    );
    $legacyDefaults = [
        'application/pdf',
        'application/zip',
        'text/plain',
        'application/epub+zip',
    ];

    $savePolicy($legacyDefaults);
    $migration->up();

    $updated = Setting::query()->where('name', 'uploading')->first()->value;
    expect($updated['types']['digitalProductFiles']['accept'])->toBe(ProductFileFormats::uploadMimes());

    $migration->up();
    $savePolicy(['application/pdf']);
    $migration->up();

    $custom = Setting::query()->where('name', 'uploading')->first()->value;
    expect($custom['types']['digitalProductFiles']['accept'])->toBe(['application/pdf']);
});
