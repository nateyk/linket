@php($image = ($category['cover_image'] ?? null) ?: (settings('branding.social_image') ? asset(settings('branding.social_image')) : null))
@include('seo.partials.public-meta', [
    'title' => $category['name'] . ' - ' . settings('branding.site_name'),
    'description' => $category['description'] ?? null,
    'canonical' => app(\App\Core\Seo\CanonicalUrl::class)->platform('blog/categories/' . rawurlencode($category['slug'])),
    'image' => $image ? (app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($image) ?? $image) : null,
])
