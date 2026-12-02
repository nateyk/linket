<?php

namespace App\Core\Seo;

use Common\Files\FileEntry;
use Illuminate\Support\Str;

final class ProductMetadata
{
    public function __construct(private CanonicalUrl $urls, private StorefrontMetadata $stores) {}

    public function publicCover(?FileEntry $cover): ?string
    {
        if (!$cover || !$cover->public || $cover->password || $cover->upload_type !== 'linkImages'
            || $cover->type !== 'image' || !in_array(strtolower((string) $cover->mime), [
                'image/jpeg', 'image/png', 'image/webp', 'image/gif',
            ], true)) {
            return null;
        }

        return $this->stores->image($cover->url);
    }

    public function resolve(array $data, ?string $publicCover = null): array
    {
        $product = $data['product'];
        $store = $data['biolink'];
        $storeMeta = $this->stores->resolve($store);
        $title = $product['title'];
        $description = Str::squish(html_entity_decode(strip_tags($product['description'] ?? ''), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        $description = Str::limit($description !== '' ? $description : $title.' - '.$storeMeta['heading'], 160);
        $canonical = $this->urls->product($store, $product['id']);
        $cover = $this->stores->image($publicCover);
        $image = $cover ?? $storeMeta['image'];

        return [
            'title' => $title.' - '.$storeMeta['heading'],
            'description' => $description,
            'canonical' => $canonical,
            'type' => ($product['type'] ?? null) === 'course' ? 'website' : 'product',
            'image' => $image,
            'cover' => $cover,
            'brandFallback' => $cover === null && $image === $this->urls->platform('images/linket-share.png'),
            'schema' => $this->schema($product, $store, $storeMeta, $description, $canonical, $cover),
        ];
    }

    private function schema(array $product, array $store, array $storeMeta, string $description, string $canonical, ?string $cover): array
    {
        $isCourse = ($product['type'] ?? null) === 'course';
        $identity = $this->identity($store, $storeMeta);
        $offer = ($product['can_buy'] ?? false) === true ? array_filter([
            '@type' => 'Offer',
            'price' => number_format(($product['price_cents'] ?? 0) / 100, 2, '.', ''),
            'priceCurrency' => strtoupper((string) ($product['currency'] ?? '')),
            'availability' => 'https://schema.org/InStock',
            'url' => $canonical,
            'seller' => $isCourse ? null : $identity,
        ]) : null;

        return array_filter([
            '@context' => 'https://schema.org',
            '@type' => $isCourse ? 'Course' : 'Product',
            'name' => $product['title'],
            'description' => $description,
            'image' => $cover,
            'url' => $canonical,
            'provider' => $isCourse ? $identity : null,
            'offers' => $offer,
        ]);
    }

    private function identity(array $store, array $storeMeta): ?array
    {
        $type = ($store['builder_mode'] ?? null) === 'creator_profile'
            ? ($store['profile_config']['seo_entity'] ?? null) : null;

        return in_array($type, ['Person', 'Organization'], true) ? [
            '@type' => $type,
            '@id' => $storeMeta['canonical'].'#creator',
            'name' => $storeMeta['heading'],
            'url' => $storeMeta['canonical'],
        ] : null;
    }
}
