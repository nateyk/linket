<?php

namespace App\Storefront;

use App\Biolinks\Models\Biolink;
use App\Links\Actions\LinkeablePublicPolicy;
use App\Stores\Models\Store;
use App\Stores\Actions\StoreAliasLookup;
use App\Stores\Actions\StoreAliasLocation;
use App\Storefront\Models\DigitalProduct;

class PublicDigitalProducts
{
    public function findBiolink(string $backHalf): Biolink|Store
    {
        // Try Store first (new canonical), fallback to Biolink for BC
        $biolink = Store::findForRendering($backHalf);
        if (!$biolink) {
            $biolink = Biolink::findForRendering($backHalf);
        }
        abort_unless($biolink, 404);

        return $this->assertBiolink($biolink);
    }

    /**
     * Only the already verified order's stable storefront id can unlock its
     * receipt. An active historical name is resolved internally, never by redirect.
     */
    public function findReceiptBiolink(string $backHalf, int $storeId): Store
    {
        $direct = Store::findForRendering($backHalf);
        if ($direct && (int) $direct->id === $storeId) {
            return $this->assertBiolink($direct);
        }

        $alias = app(StoreAliasLookup::class)->find(StoreAliasLocation::forRequest($backHalf), $direct);
        abort_unless($alias && (int) $alias->id === $storeId, 404);

        return $this->assertBiolink($alias);
    }

    public function assertBiolink(Biolink|Store $biolink): Biolink|Store
    {
        $biolink->loadMissing(['user', 'domain', 'rules', 'pixels', 'appearance']);
        abort_unless(app(LinkeablePublicPolicy::class)->isAccessible($biolink), 404);

        return $biolink;
    }

    public function products(Biolink|Store $biolink)
    {
        $this->assertBiolink($biolink);
        request()->attributes->set('publicStore', $biolink);

        return $biolink->digitalProducts()
            ->publiclyListed()
            ->with([
                'cover',
                'creator',
                'samples',
                // Aggregates ride along here so the resource never issues
                // per-product count queries (see PublicDigitalProductResource).
                'course' => fn($query) => $query->withCount([
                    'chapters',
                    'lessons' => fn($lessonQuery) => $lessonQuery->where('course_lessons.status', 'published'),
                ]),
            ])
            ->when(\App\TelegramAccess\TelegramOfferVisibility::enabled(), fn ($query) => $query->with('telegramOffer'))
            ->withCount('files')
            ->latest('digital_products.approved_at');
    }

    public function product(Biolink|Store $biolink, DigitalProduct $digitalProduct): DigitalProduct
    {
        return $this->products($biolink)
            ->whereKey($digitalProduct->id)
            ->firstOrFail();
    }

    public function productForOrder(Biolink|Store $biolink, int $digitalProductId): DigitalProduct
    {
        $this->assertBiolink($biolink);
        request()->attributes->set('publicStore', $biolink);

        return DigitalProduct::query()
            ->withTrashed()
            ->whereKey($digitalProductId)
            ->with(['cover', 'creator', 'samples'])
            ->withCount('files')
            ->firstOrFail();
    }
}
