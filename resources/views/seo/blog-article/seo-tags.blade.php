@php($urls = app(\App\Core\Seo\CanonicalUrl::class))
@php($canonical = $urls->platform('blog/' . rawurlencode($article['slug'])))
@php($coverImage = ($article['cover_image'] ?? null) ?: (settings('branding.social_image') ? asset(settings('branding.social_image')) : null))
@php($description = ($article['meta_description'] ?? null) ?: (($article['excerpt'] ?? null) ?: \Illuminate\Support\Str::limit($article['body_text'] ?? '', 160, '')))
@php($translations = collect($article['translations'] ?? [])->filter(fn ($item) => in_array($item['language'], ['en', 'am'], true)))
@if ($translations->count() > 1)
    @foreach ($translations as $translation)
        <link rel="alternate" hreflang="{{ $translation['language'] }}" href="{{ $urls->platform('blog/' . rawurlencode($translation['slug'])) }}" />
    @endforeach
@endif
@include('seo.partials.public-meta', [
    'title' => (($article['meta_title'] ?? null) ?: $article['title']) . ' - ' . settings('branding.site_name'),
    'description' => $description,
    'canonical' => $canonical,
    'type' => 'article',
    'image' => $coverImage ? ($urls->imageUrl($coverImage) ?? $coverImage) : null,
])

<meta property="og:locale" content="{{ ($article['language'] ?? 'en') === 'am' ? 'am_ET' : 'en_ET' }}" />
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
    'inLanguage' => $article['language'] ?? 'en',
    'breadcrumb' => ($article['category']['slug'] ?? null) ? [
        '@type' => 'BreadcrumbList',
        'itemListElement' => [
            ['@type' => 'ListItem', 'position' => 1, 'name' => ($article['language'] ?? 'en') === 'am' ? 'ብሎግ' : 'Blog', 'item' => $urls->platform('blog')],
            ['@type' => 'ListItem', 'position' => 2, 'name' => $article['category']['name'], 'item' => $urls->platform('blog/categories/' . rawurlencode($article['category']['slug']))],
            ['@type' => 'ListItem', 'position' => 3, 'name' => $article['title'], 'item' => $canonical],
        ],
    ] : null,
    'description' => $description ?: null,
    'image' => $coverImage ? (app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($coverImage) ?? $coverImage) : null,
    'datePublished' => $article['published_at'] ?? $article['created_at'],
    'dateModified' => $article['updated_at'],
    'author' => !empty($article['author']['name']) ? [
        '@type' => 'Person',
        'name' => $article['author']['name'],
    ] : null,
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
