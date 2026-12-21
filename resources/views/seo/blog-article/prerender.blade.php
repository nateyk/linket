@extends('common::prerender.base')

@section('head')
    {!! $seoTags !!}
@endsection

@section('body')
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
            <h2>{{ __('Related Articles') }}</h2>
            <ul>
                @foreach ($relatedArticles->resolve() as $article)
                    <li>
                        <a href="{{ app(\App\Core\Seo\CanonicalUrl::class)->platform('blog/' . rawurlencode($article['slug'])) }}">{{ $article['title'] }}</a>
                    </li>
                @endforeach
            </ul>
        </section>
    @endif
@endsection
