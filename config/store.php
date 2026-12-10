<?php

return [
    // Deprecated alias – canonical is config('stores.table_rename_done'). Keep synchronized via same env.
    'table_rename_done' => env('STORES_TABLE_RENAME_DONE', false),
    'alias_compat' => true,
    'currency' => env('STOREFRONT_CURRENCY', 'etb'),
    'courses_require_approval' => env('COURSES_REQUIRE_APPROVAL', false),
    'download_days' => 7,
    'download_limit' => 10,
    'payout_hold_days' => env('DIGITAL_PRODUCTS_PAYOUT_HOLD_DAYS', 0),
    // Deprecated alias: derived from the single source of truth so it can
    // never drift from the capability definition again. New code must use
    // App\Storefront\ProductFileFormats directly.
    'allowed_extensions' => \App\Storefront\ProductFileFormats::extensions(),
    'default_benefits' => [
        'platform_fee_percent' => 0.0,
        'commission_bps' => 0,
        'max_products' => 5,
        'max_free_products' => 5,
        'max_paid_products' => 5,
        'max_courses' => 2,
        'max_upload_bytes' => 1073741824,
        'max_course_storage_bytes' => 1073741824,
        'course_creation_enabled' => true,
        'course_video_upload_enabled' => true,
        'max_storefronts' => 1,
        'max_stores' => 1,
        'max_workspaces' => 1,
        'tracking_pixels_enabled' => false,
        'advanced_analytics_enabled' => false,
    ],
    // Demo-only defaults. Existing database prices remain administrator-managed.
    'demo_pro_prices' => [
        ['amount' => 299, 'currency' => 'ETB', 'interval' => 'month', 'interval_count' => 1],
        ['amount' => 2699, 'currency' => 'ETB', 'interval' => 'year', 'interval_count' => 1],
    ],
    'demo_benefits' => [
        'free' => [
            'platform_fee_percent' => 0.0,
            'commission_bps' => 0,
            'max_products' => 5,
            'max_free_products' => 5,
            'max_paid_products' => 5,
            'max_courses' => 2,
            'max_upload_bytes' => 1073741824,
            'max_course_storage_bytes' => 1073741824,
            'course_creation_enabled' => true,
            'course_video_upload_enabled' => true,
            'max_storefronts' => 1,
            'max_stores' => 1,
            'max_workspaces' => 1,
            'tracking_pixels_enabled' => false,
            'advanced_analytics_enabled' => false,
        ],
        'pro' => [
            'platform_fee_percent' => 0.0,
            'commission_bps' => 0,
            'max_products' => null,
            'max_free_products' => null,
            'max_paid_products' => null,
            'max_courses' => null,
            'max_upload_bytes' => 21474836480,
            'max_course_storage_bytes' => 21474836480,
            'course_creation_enabled' => true,
            'course_video_upload_enabled' => true,
            'max_storefronts' => 1,
            'max_stores' => 1,
            'max_workspaces' => 1,
            'tracking_pixels_enabled' => true,
            'advanced_analytics_enabled' => true,
        ],
    ],
];
