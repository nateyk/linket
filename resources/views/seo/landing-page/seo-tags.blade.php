@php
    $platform = app(\App\Core\Seo\CanonicalUrl::class)->platform();
    $root = rtrim($platform, '/').'/';
    $brand = settings('branding.site_name') ?: 'Linket';
    $customImage = settings('branding.social_image');
    $organization = $root.'#organization';
    $schema = \Common\Core\Prerender\SafeJsonLd::encode([
        '@context' => 'https://schema.org',
        '@graph' => [
            [
                '@type' => 'Organization',
                '@id' => $organization,
                'name' => $brand,
                'url' => $platform,
                'logo' => $root.'images/linket-icon.png',
            ],
            [
                '@type' => 'WebSite',
                '@id' => $root.'#website',
                'name' => $brand,
                'url' => $platform,
                'publisher' => ['@id' => $organization],
            ],
        ],
    ]);
@endphp
@include('seo.partials.public-meta', [
    'title' => $brand . ' - Sell Digital Products in Ethiopia',
    'description' => 'Create your online storefront for ebooks, digital downloads, courses and services. Sell digital products in Ethiopia with ' . $brand . '.',
    'canonical' => $platform,
    'image' => $customImage ? asset($customImage) : $root.'images/linket-share.png',
])
@if (!$customImage)
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Linket wordmark and blue app icon" />
    <meta name="twitter:image:alt" content="Linket wordmark and blue app icon" />
@endif
@if ($schema)
    <script type="application/ld+json">{!! $schema !!}</script>
@endif
