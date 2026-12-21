@php($image = ($category['cover_image'] ?? null) ?: (settings('branding.social_image') ? asset(settings('branding.social_image')) : null))
@php($image = ($category['cover_image'] ?? null) ?: (settings('branding.social_image') ? asset(settings('branding.social_image')) : null))
@php($canonical = app(\App\Core\Seo\CanonicalUrl::class)->blogListing('blog/categories/' . rawurlencode($category['slug']), $pagination['current_page'] ?? 1))
@php($page = $pagination['current_page'] ?? 1)
@php($heading = $category['name'] . ($page > 1 ? ' - ' . __('Page :page', ['page' => $page]) : ''))
@include('seo.partials.public-meta', [
    'title' => $heading . ' - ' . settings('branding.site_name'),
    'description' => ($category['description'] ?? null) ?: __('Articles in :category.', ['category' => $category['name']]),
    'canonical' => $canonical,
    'image' => $image ? (app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($image) ?? $image) : null,
])
@if (($pagination['total'] ?? 0) === 0)
    <meta name="robots" content="noindex, follow" />
@endif
