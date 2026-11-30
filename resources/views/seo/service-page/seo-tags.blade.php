@php($service = $data['service'])
@php($plainDescription = trim(preg_replace('/\s+/', ' ', strip_tags($service['short_description'] ?? $service['description'] ?? ''))))
@php($storeName = $data['store']['name'])
@php($metaDescription = $plainDescription !== '' ? \Illuminate\Support\Str::limit($plainDescription, 160) : $service['title'] . ' - ' . $storeName)
@php($canonical = app(\App\Core\Seo\CanonicalUrl::class)->service($data['store'], $service['slug']))
@include('seo.partials.public-meta', [
    'title' => $service['title'] . ' — ' . $storeName,
    'description' => $metaDescription,
    'canonical' => $canonical,
    'image' => $service['cover']['url'] ?? null,
])

{{-- A service is an offer a visitor negotiates off-platform, so the schema
     advertises the provider and the price band, never a purchasable offer. --}}
<script type="application/ld+json">
{!! json_encode(array_filter([
    '@@context' => 'https://schema.org',
    '@type' => 'Service',
    'name' => $service['title'] ?? null,
    'description' => $metaDescription,
    'image' => $service['cover']['url'] ?? null,
    'url' => $canonical,
    'serviceType' => $service['category'] ?? null,
    'provider' => [
        '@type' => 'Organization',
        'name' => $storeName,
        'url' => app(\App\Core\Seo\CanonicalUrl::class)->storefront($data['store']),
    ],
]), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE) !!}
</script>