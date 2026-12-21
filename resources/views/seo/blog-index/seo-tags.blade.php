@php($image = ($cover_image ?? null) ?: (settings('branding.social_image') ? asset(settings('branding.social_image')) : null))
@php($canonical = app(\App\Core\Seo\CanonicalUrl::class)->blogListing('blog', $pagination['current_page'] ?? 1, $search ?? null))
@php($page = $pagination['current_page'] ?? 1)
@php($heading = ($title ?? 'Blog') . ($page > 1 ? ' - ' . __('Page :page', ['page' => $page]) : ''))
@include('seo.partials.public-meta', [
    'title' => $heading . ' - ' . settings('branding.site_name'),
    'description' => $description ?? __('Insights, guides, and product updates to help you get the most out of Linket.'),
    'canonical' => $canonical,
    'image' => $image ? (app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($image) ?? $image) : null,
])
@if (($search ?? '') !== '' || ($pagination['total'] ?? 0) === 0)
    <meta name="robots" content="noindex, follow" />
@endif
