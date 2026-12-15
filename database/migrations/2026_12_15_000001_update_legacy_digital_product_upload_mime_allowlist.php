<?php

use App\Storefront\ProductFileFormats;
use Common\Settings\Models\Setting;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Arr;

return new class extends Migration {
    public function up(): void
    {
        $setting = Setting::query()->where('name', 'uploading')->first();
        $uploading = $setting?->value;

        if (!is_array($uploading)) {
            return;
        }

        $accept = Arr::get($uploading, 'types.digitalProductFiles.accept');

        if (!is_array($accept)) {
            return;
        }

        $normalize = static function (array $types): array {
            $types = array_values(array_unique(array_map(
                static fn(mixed $type): string => strtolower(trim((string) $type)),
                $types,
            )));
            sort($types);

            return $types;
        };

        $legacyDefault = [
            'application/pdf',
            'application/zip',
            'text/plain',
            'application/epub+zip',
        ];

        if ($normalize($accept) !== $normalize($legacyDefault)) {
            return;
        }

        Arr::set(
            $uploading,
            'types.digitalProductFiles.accept',
            ProductFileFormats::uploadMimes(),
        );

        $setting->value = $uploading;
        $setting->save();
    }

    public function down(): void
    {
    }
};
