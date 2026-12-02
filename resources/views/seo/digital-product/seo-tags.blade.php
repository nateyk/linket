@php($meta = app(\App\Core\Seo\ProductMetadata::class)->resolve($data, $productCover ?? null))
@include('seo.partials.public-meta', $meta)
@if ($meta['brandFallback'])
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Linket wordmark and blue app icon" />
    <meta name="twitter:image:alt" content="Linket wordmark and blue app icon" />
@endif
<script type="application/ld+json">{!! \Common\Core\Prerender\SafeJsonLd::encode($meta['schema']) !!}</script>
