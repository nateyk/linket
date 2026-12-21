@extends('common::prerender.base')

@section('head')
    {!! $seoTags !!}
@endsection

@section('body')
    <main>
        <h1>{{ __('Blog') }}</h1>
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
            @include('seo.blog-listing-pagination', ['path' => 'blog'])
        @else
            <p>{{ __('No articles found.') }}</p>
        @endif
    </main>
@endsection
