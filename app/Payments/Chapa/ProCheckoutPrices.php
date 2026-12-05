<?php

declare(strict_types=1);

namespace App\Payments\Chapa;

use Common\Billing\Models\Price;
use Common\Billing\Models\Product;

final class ProCheckoutPrices
{
    public static function monthly(Product $product): ?Price
    {
        return $product->prices()->where('currency', 'ETB')->where('interval', 'month')
            ->where('interval_count', 1)->where('amount', '>', 0)
            ->reorder('default', 'desc')->orderByDesc('id')->first();
    }

    public static function annual(Product $product): ?Price
    {
        if (!$product->chapa_annual_price_id) {
            return null;
        }
        $price = $product->prices()->find($product->chapa_annual_price_id);

        return $price && self::isAnnual($price) ? $price : null;
    }

    public static function isAnnual(Price $price): bool
    {
        return strtoupper((string) $price->currency) === 'ETB' && $price->amount > 0
            && (($price->interval === 'year' && $price->interval_count === 1)
                || ($price->interval === 'month' && $price->interval_count === 12));
    }

    public static function assertCurrent(Product $product, Price $price): void
    {
        if ($product->system_key !== 'pro') {
            return;
        }
        $current = self::isAnnual($price) ? self::annual($product) : self::monthly($product);
        abort_unless($current && $price->id === $current->id, 409,
            __('The plan price has changed. Refresh and try again.'));
    }
}
