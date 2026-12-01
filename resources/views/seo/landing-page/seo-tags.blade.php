@include('seo.partials.public-meta', [
    'title' => settings('branding.site_name') . ' - Sell Digital Products in Ethiopia',
    'description' => 'Create your online storefront for ebooks, digital downloads, courses and services. Sell digital products in Ethiopia with ' . settings('branding.site_name') . '.',
    'canonical' => app(\App\Core\Seo\CanonicalUrl::class)->platform(),
    'image' => settings('branding.social_image') ? asset(settings('branding.social_image')) : null,
])
