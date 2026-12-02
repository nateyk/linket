<?php

namespace App\Core\Seo;

use App\Storefront\Models\DigitalProduct;

final class ProductSearchOverrides
{
    public static function rules(): array
    {
        return [
            'seo_title' => 'sometimes|nullable|string|max:80',
            'seo_description' => 'sometimes|nullable|string|max:160',
        ];
    }

    public static function published(DigitalProduct $product): array
    {
        $snapshot = $product->pending_review_snapshot;

        if (is_array($snapshot)) {
            return [
                'seo_title' => $snapshot['seo_title'] ?? null,
                'seo_description' => $snapshot['seo_description'] ?? null,
            ];
        }

        return [
            'seo_title' => $product->seo_title,
            'seo_description' => $product->seo_description,
        ];
    }
}
