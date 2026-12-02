@php($plainDescription = trim(preg_replace('/\s+/', ' ', strip_tags($data['product']['description'] ?? ''))))
@php($metaDescription = $plainDescription !== '' ? \Illuminate\Support\Str::limit($plainDescription, 160) : $data['product']['title'] . ' - ' . $data['biolink']['name'])
@php($canonical = app(\App\Core\Seo\CanonicalUrl::class)->product($data['biolink'], $data['product']['id']))
@include('seo.partials.public-meta', [
    'title' => $data['product']['title'],
    'description' => $metaDescription,
    'canonical' => $canonical,
    'type' => 'product',
    'image' => $data['product']['cover']['url'] ?? null,
])

@php($schemaOfferPrice = number_format(($data['product']['price_cents'] ?? 0) / 100, 2, '.', ''))
<script type="application/ld+json">
{!! \Common\Core\Prerender\SafeJsonLd::encode(array_filter([
    '@@context' => 'https://schema.org',
    '@type' => 'Product',
    'name' => $data['product']['title'],
    'description' => $metaDescription,
    'image' => $data['product']['cover']['url'] ?? null,
    'url' => $canonical,
    'offers' => ($data['product']['can_buy'] ?? false) === true ? [
        '@type' => 'Offer',
        'price' => $schemaOfferPrice,
        'priceCurrency' => strtoupper((string) ($data['product']['currency'] ?? '')),
        'availability' => 'https://schema.org/InStock',
        'url' => $canonical,
    ] : null,
])) !!}
</script>
