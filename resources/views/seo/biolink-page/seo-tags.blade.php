@include('seo.partials.public-meta', $storeMeta ?? app(\App\Core\Seo\StorefrontMetadata::class)->resolve($data))
