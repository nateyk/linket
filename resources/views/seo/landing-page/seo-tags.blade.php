@php
    $urls = app(\\App\\Core\\Seo\\CanonicalUrl::class);
    $platform = $urls->platform();
    $root = rtrim($platform, '/').'/';
    $brand = settings('branding.site_name') ?: 'Linket';
    $description = 'Build your storefront with '.$brand.'. Sell digital products and online courses, list services, and manage your digital business in Ethiopia.';
    $customImage = settings('branding.social_image');
    $organization = $root.'#organization';
    $schema = \\Common\\Core\\Prerender\\SafeJsonLd::encode([
        '@context' => 'https://schema.org',
        '@graph' => [
            [
                '@type' => 'Organization',
                '@id' => $organization,
                'name' => $brand,
                'url' => $platform,
                'logo' => $urls->publicImage('images/linket-icon.png'),
                'description' => $description,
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
    'title' => $brand.' - Sell Digital Products & Courses in Ethiopia',
    'description' => $description,
    'canonical' => $platform,
    'image' => $customImage
        ? ($urls->imageUrl(asset($customImage)) ?? asset($customImage))
        : $urls->publicImage('images/linket-share.png'),
])
<meta property="og:locale" content="en_ET" />
@if (!$customImage)
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Linket wordmark and blue app icon" />
    <meta name="twitter:image:alt" content="Linket wordmark and blue app icon" />
@endif
@if ($schema)
    <script type="application/ld+json">{!! $schema !!}</script>
@endif
