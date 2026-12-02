@include('seo.partials.public-meta', $storeMeta ?? app(\App\Core\Seo\StorefrontMetadata::class)->resolve($data))
@if (!empty($storeSchema))
    <script type="application/ld+json">{!! \Common\Core\Prerender\SafeJsonLd::encode($storeSchema) !!}</script>
@endif
