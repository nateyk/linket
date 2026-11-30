@include('seo.partials.public-meta', [
    'title' => settings('branding.site_name') . ' - Digital Products for Ethiopian Creators',
    'description' => 'Create your storefront, sell digital products, and receive payments directly through Ethiopian banks and wallets with ' . settings('branding.site_name') . '.',
    'canonical' => app(\App\Core\Seo\CanonicalUrl::class)->platform(),
    'image' => settings('branding.social_image') ? asset(settings('branding.social_image')) : null,
])
