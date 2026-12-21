@extends('common::prerender.base')

@section('head')
    {!! $seoTags !!}
@endsection

@section('body')
    <main>
        <nav><a href="{{ app(\App\Core\Seo\CanonicalUrl::class)->platform('blog') }}">{{ __('Blog') }}</a></nav>
        <h1>{{ $category['name'] }}</h1>
        @if ($category['description'])
            <p>{{ $category['description'] }}</p>
        @endif
        @php($items = $articles->resolve())
        @if ($items)
            <ul>
                @foreach ($items as $article)
                    <li>
                        <h2><a href="{{ app(\App\Core\Seo\CanonicalUrl::class)->platform('blog/' . rawurlencode($article['slug'])) }}">{{ $article['title'] }}</a></h2>
                        <p>{{ $article['excerpt'] }}</p>
                        <small>{{ $article['published_at'] }}</small>
                    </li>
                @endforeach
            </ul>
            @include('seo.blog-listing-pagination', ['path' => 'blog/categories/' . rawurlencode($category['slug'])])
        @else
            <p>{{ __('No articles in this category.') }}</p>
        @endif
    </main>
@endsection
