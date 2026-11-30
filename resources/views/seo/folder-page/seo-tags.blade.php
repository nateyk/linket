@include('seo.partials.public-meta', [
    'title' => ($data['name'] ?? null) ?: settings('branding.site_name'),
    'description' => ($data['description'] ?? null) ?: (($data['name'] ?? null) ?: settings('branding.site_name')) . ' - ' . settings('branding.site_name'),
    'canonical' => app(\App\Core\Seo\CanonicalUrl::class)->storefront($data),
    'image' => $data['image'] ?? null,
])
