@php($urls = app(\App\Core\Seo\CanonicalUrl::class))
@php($canonical = $urls->platform('blog/' . rawurlencode($article['slug'])))
@php($coverImage = ($article['cover_image'] ?? null) ?: (settings('branding.social_image') ? asset(settings('branding.social_image')) : null))
@include('seo.partials.public-meta', [
    'title' => $article['title'] . ' - ' . settings('branding.site_name'),
    'description' => $article['meta_description'] ?? $article['excerpt'] ?? null,
    'canonical' => $canonical,
    'type' => 'article',
    'image' => $coverImage ? ($urls->imageUrl($coverImage) ?? $coverImage) : null,
])

<meta property="article:published_time" content="{{ $article['published_at'] ?? $article['created_at'] }}" />
<meta property="article:modified_time" content="{{ $article['updated_at'] }}" />
@if ($article['category']['name'] ?? null)
    <meta property="article:section" content="{{ $article['category']['name'] }}" />
@endif
@if ($article['author']['name'] ?? null)
    <meta property="article:author" content="{{ $article['author']['name'] }}" />
@endif

<script type="application/ld+json">
{!! \Common\Core\Prerender\SafeJsonLd::encode(array_filter([
    '@@context' => 'https://schema.org',
    '@type' => 'BlogPosting',
    'headline' => $article['title'],
    'description' => $article['meta_description'] ?? $article['excerpt'],
    'image' => $coverImage ? (app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($coverImage) ?? $coverImage) : null,
    'datePublished' => $article['published_at'] ?? $article['created_at'],
    'dateModified' => $article['updated_at'],
    'author' => [
        '@type' => 'Person',
        'name' => $article['author']['name'] ?? settings('branding.site_name'),
    ],
    'publisher' => [
        '@type' => 'Organization',
        'name' => settings('branding.site_name'),
        'logo' => [
            '@type' => 'ImageObject',
            'url' => $urls->imageUrl(asset(settings('branding.logo_dark') ?? '')) ?? asset(settings('branding.logo_dark') ?? ''),
        ],
    ],
    'mainEntityOfPage' => [
        '@type' => 'WebPage',
        '@id' => $canonical,
    ],
    'wordCount' => $article['reading_time_minutes'] ? $article['reading_time_minutes'] * 200 : null,
    'commentCount' => $article['comments_count'] ?? 0,
])) !!}
</script>