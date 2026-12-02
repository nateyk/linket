<?php

namespace App\Core\Seo;

use App\Stores\Models\Store;

final class StorefrontSchema
{
    public function __construct(private CanonicalUrl $urls, private StorefrontMetadata $metadata) {}

    public function attach(Store $store, array $options): array
    {
        $type = $store->profile_config['seo_entity'] ?? null;
        if (!$store->isCreatorProfile() || !in_array($type, ['Person', 'Organization'], true)) {
            return $options;
        }

        $data = $options['data']->resolve();
        $options['data'] = ['data' => $data, 'storeSchema' => $this->build($store, $data)];

        return $options;
    }

    public function build(Store $store, array $data): array
    {
        $meta = $this->metadata->resolve($data);
        $url = $meta['canonical'];
        $page = [
            '@context' => 'https://schema.org',
            '@type' => 'ProfilePage',
            '@id' => $url.'#profile',
            'url' => $url,
            'mainEntity' => [
                '@type' => $store->profile_config['seo_entity'],
                '@id' => $url.'#creator',
                'name' => $meta['heading'],
                'url' => $url,
            ],
        ];
        $items = $this->items($store, $data);
        if ($items) {
            $page['mentions'] = ['@type' => 'ItemList', 'itemListElement' => $items];
        }

        return $page;
    }

    private function items(Store $store, array $data): array
    {
        $products = $store->digitalProducts()->publiclyListed()
            ->where('digital_products.user_id', $store->user_id)
            ->where('digital_products.workspace_id', $store->workspace_id)
            ->orderBy('digital_products.id')->limit(20)->get(['digital_products.id', 'digital_products.title']);
        $services = $store->creatorServices()->published()
            ->where('user_id', $store->user_id)->where('workspace_id', $store->workspace_id)
            ->orderBy('id')->limit(20)->get(['title', 'slug']);

        $items = [];
        foreach ($products as $product) {
            $items[] = $this->entry(count($items), $product->title, $this->urls->product($data, $product->id));
        }
        foreach ($services as $service) {
            $items[] = $this->entry(count($items), $service->title, $this->urls->service($data, $service->slug));
        }

        return $items;
    }

    private function entry(int $index, string $name, string $url): array
    {
        return ['@type' => 'ListItem', 'position' => $index + 1, 'name' => $name, 'url' => $url];
    }
}
