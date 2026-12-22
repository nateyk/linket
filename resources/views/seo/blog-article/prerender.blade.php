@extends('common::prerender.base')

@section('language', in_array($article['language'] ?? 'en', ['en', 'am'], true) ? $article['language'] ?? 'en' : 'en')

@section('head')
    {!! $seoTags !!}
@endsection

@section('body')
    <nav aria-label="{{ ($article['language'] ?? 'en') === 'am' ? 'የገጽ መንገድ' : 'Breadcrumb' }}">
        <a href="{{ app(\App\Core\Seo\CanonicalUrl::class)->platform('blog') }}">{{ ($article['language'] ?? 'en') === 'am' ? 'ብሎግ' : 'Blog' }}</a>
        @if ($article['category']['slug'] ?? null)
            <span aria-hidden="true"> / </span>
            <a href="{{ app(\App\Core\Seo\CanonicalUrl::class)->platform('blog/categories/' . rawurlencode($article['category']['slug'])) }}">{{ $article['category']['name'] }}</a>
        @endif
        <span aria-hidden="true"> / </span><span aria-current="page">{{ $article['title'] }}</span>
    </nav>
    @if (count($article['translations'] ?? []) > 1)
        <nav aria-label="{{ ($article['language'] ?? 'en') === 'am' ? 'ቋንቋ' : 'Article language' }}">
            @foreach ($article['translations'] as $translation)
                @if ($translation['language'] !== ($article['language'] ?? 'en') && in_array($translation['language'], ['en', 'am'], true))
                    <a lang="{{ $translation['language'] }}" hreflang="{{ $translation['language'] }}" href="{{ app(\App\Core\Seo\CanonicalUrl::class)->platform('blog/' . rawurlencode($translation['slug'])) }}">{{ $translation['language'] === 'am' ? 'በአማርኛ ያንብቡ' : 'Read in English' }}</a>
                @endif
            @endforeach
        </nav>
    @endif
    <article>
        <header>
                <h1>{{ $article['title'] }}</h1>
            <div class="meta">
                <time datetime="{{ $article['published_at'] ?? $article['created_at'] }}">
                    {{ $article['published_at'] ?? $article['created_at'] }}
                </time>
                @isset ($article['category']['name'])
                    <span class="category">{{ $article['category']['name'] }}</span>
                @endisset
                @isset ($article['author']['name'])
                    <span class="author">{{ $article['author']['name'] }}</span>
                @endisset
                <span class="reading-time">{{ $article['reading_time_minutes'] ?? 1 }} min read</span>
            </div>
        </header>
        
        @isset ($article['cover_image'])
            <img src="{{ app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($article['cover_image']) ?? $article['cover_image'] }}" alt="{{ $article['title'] }}" />
        @endisset
        
        <div class="content">
            {!! $article['body'] !!}
        </div>
    </article>
    
    @if ($relatedArticles->resolve())
        <section class="related-articles">
            <h2>{{ ($article['language'] ?? 'en') === 'am' ? 'ተዛማጅ ጽሑፎች' : 'Related articles' }}</h2>
            <ul>
                @foreach ($relatedArticles->resolve() as $article)
                    <li>
                        <a href="{{ app(\App\Core\Seo\CanonicalUrl::class)->platform('blog/' . rawurlencode($article['slug'])) }}">{{ $article['title'] }}</a>
                        @if ($article['excerpt'] ?? null)
                            <p>{{ $article['excerpt'] }}</p>
                        @endif
                    </li>
                @endforeach
            </ul>
        </section>
    @endif
@endsection
