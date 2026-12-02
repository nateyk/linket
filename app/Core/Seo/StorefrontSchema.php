<?php

namespace App\Core\Seo;

use App\Stores\Models\Store;

final class StorefrontSchema
{
    public function __construct(private StorefrontMetadata $metadata, private StorefrontCatalog $catalog) {}

    public function attach(Store $store, array $options): array
    {
        $type = $store->profile_config['seo_entity'] ?? null;
        $hasIdentity = $store->isCreatorProfile() && in_array($type, ['Person', 'Organization'], true);
        $crawler = !isApiRequest() && isCrawler();

        if (!$hasIdentity && !$crawler) {
            return $options;
        }

        $data = $options['data']->resolve();
        $entries = $this->catalog->entries($store, $data);
        $options['data'] = ['data' => $data];
        if ($hasIdentity) {
            $options['data']['storeSchema'] = $this->build($store, $data, $entries);
        }
        if ($crawler) {
            $options['data']['storeCatalog'] = $entries;
        }

        return $options;
    }

    public function build(Store $store, array $data, ?array $entries = null): array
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
        $items = array_map(
            fn ($index, $entry) => ['@type' => 'ListItem', 'position' => $index + 1, ...$entry],
            array_keys($entries ??= $this->catalog->entries($store, $data)),
            $entries,
        );
        if ($items) {
            $page['mentions'] = ['@type' => 'ItemList', 'itemListElement' => $items];
        }

        return $page;
    }
}
