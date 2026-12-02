<?php

namespace App\Core\Seo;

use App\Stores\Models\Store;

final class StorefrontCatalog
{
    public function __construct(private CanonicalUrl $urls) {}

    public function entries(Store $store, array $data): array
    {
        $products = $store->digitalProducts()->publiclyListed()
            ->where('digital_products.user_id', $store->user_id)
            ->where('digital_products.workspace_id', $store->workspace_id)
            ->orderBy('digital_products.id')->limit(20)->get(['digital_products.id', 'digital_products.title', 'digital_products.pending_review_snapshot']);
        $services = $store->creatorServices()->published()
            ->where('user_id', $store->user_id)->where('workspace_id', $store->workspace_id)
            ->orderBy('id')->limit(20)->get(['title', 'slug']);

        $items = [];
        foreach ($products as $product) {
            $items[] = [
                'name' => $product->pending_review_snapshot['title'] ?? $product->title,
                'url' => $this->urls->product($data, $product->id),
            ];
        }
        foreach ($services as $service) {
            $items[] = [
                'name' => $service->title,
                'url' => $this->urls->service($data, $service->slug),
            ];
        }

        return $items;
    }
}
