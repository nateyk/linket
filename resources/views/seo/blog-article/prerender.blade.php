@extends('common::prerender.base')

@php($language = in_array($article['language'] ?? 'en', ['en', 'am'], true) ? $article['language'] ?? 'en' : 'en')
@php($articleUrl = app(\App\Core\Seo\CanonicalUrl::class)->platform('blog/'.rawurlencode($article['slug'])))
@php($reading = app(\Common\Blog\BlogArticlePresentation::class)->prepare($article['body'] ?? '', $language, $articleUrl))

@section('language', in_array($article['language'] ?? 'en', ['en', 'am'], true) ? $article['language'] ?? 'en' : 'en')

@section('head')
    {!! $seoTags !!}
    <style>
        :root { color-scheme: light dark; }
        body { margin: 0; color: #18202e; background: #fff; font-family: system-ui, sans-serif; }
        .blog-reading { box-sizing: border-box; max-width: 48rem; margin: auto; padding: 2rem 1.25rem 4rem; }
        .blog-reading h1 { font-size: clamp(2rem, 5vw, 2.5rem); line-height: 1.2; letter-spacing: -.025em; }
        .blog-reading .content { font-size: 1.125rem; line-height: 1.8; overflow-wrap: anywhere; }
        .blog-reading .content h2, .blog-reading .content h3 { line-height: 1.35; margin-top: 2em; scroll-margin-top: 2rem; }
        .blog-reading :is(img, table) { max-width: 100%; height: auto; }
        .blog-reading a { color: #2563eb; text-underline-offset: .18em; }
        .blog-reading a:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; }
        .blog-reading nav, .blog-reading .meta { margin-block: 1rem; }
        .blog-reading:lang(am) { font-family: "Noto Sans Ethiopic", "Abyssinica SIL", Nyala, "Segoe UI", sans-serif; line-height: 1.85; }
        .blog-reading:lang(am) :is(h1, h2, h3) { letter-spacing: normal; line-height: 1.55; }
        @media (prefers-color-scheme: dark) {
            body { color: #e7eaf0; background: #16191f; }
            .blog-reading a { color: #9bbaff; }
        }
    </style>
@endsection

@section('body')
  <main class="blog-reading" lang="{{ $language }}">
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
                <span class="reading-time">{{ $language === 'am' ? "ለማንበብ {$reading['minutes']} ደቂቃ" : "{$reading['minutes']} min read" }}</span>
            </div>
        </header>
        
        @isset ($article['cover_image'])
            <img src="{{ app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($article['cover_image']) ?? $article['cover_image'] }}" alt="{{ $article['title'] }}" />
        @endisset
        
        @if ($reading['showContents'])
            <nav aria-label="{{ $language === 'am' ? 'የይዘት ማውጫ' : 'Table of contents' }}">
                <h2>{{ $language === 'am' ? 'የይዘት ማውጫ' : 'Table of contents' }}</h2>
                <ol>
                    @foreach ($reading['headings'] as $heading)
                        <li><a href="{{ $articleUrl }}#{{ $heading['id'] }}">{{ $heading['text'] }}</a></li>
                    @endforeach
                </ol>
            </nav>
        @endif
        <div class="content">
            {!! $reading['html'] !!}
        </div>
        @if ($article['call_to_action'] ?? null)
            <section>
                <h2>{{ $language === 'am' ? 'በሊንኬት ይጀምሩ' : 'Get started with Linket' }}</h2>
                <a href="{{ app(\App\Core\Seo\CanonicalUrl::class)->platform($article['call_to_action']['path']) }}">{{ $article['call_to_action']['label'] }}</a>
            </section>
        @endif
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
  </main>
@endsection
