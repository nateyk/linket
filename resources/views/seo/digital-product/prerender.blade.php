@extends('common::prerender.base')

@section('head')
    {!! $seoTags !!}
@endsection

@section('body')
    <h1>{{ $data['product']['title'] }}</h1>
    <p>{{ number_format(($data['product']['price_cents'] ?? 0) / 100, 2) }} {{ strtoupper((string) ($data['product']['currency'] ?? '')) }}</p>

    @php($plainDescription = trim(preg_replace('/\s+/', ' ', strip_tags($data['product']['description'] ?? ''))))
    @if ($plainDescription !== '')
        <p>{{ $plainDescription }}</p>
    @endif

    @if (!empty($productCover))
        <img src="{{ app(\App\Core\Seo\CanonicalUrl::class)->imageUrl($productCover) ?? $productCover }}" alt="{{ $data['product']['title'] }}" />
    @endif

    <p>{{ $data['creator']['name'] ?? '' }}</p>

    <a href="{{ app(\App\Core\Seo\CanonicalUrl::class)->product($data['biolink'], $data['product']['id']) }}">
        {{ __('View product') }}
    </a>
@endsection
