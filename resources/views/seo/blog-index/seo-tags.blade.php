@php($image = ($cover_image ?? null) ?: (settings('branding.social_image') ? asset(settings('branding.social_image')) : null))
@include('seo.partials.public-meta', [
    'title' => ($title ?? 'Blog') . ' - ' . settings('branding.site_name'),
    'description' => $description ?? null,
    'canonical' => app(\App\Core\Seo\CanonicalUrl::class)->platform('blog'),
    'image' => $image ? (app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($image) ?? $image) : null,
])
