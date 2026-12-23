@extends('common::framework')

@if (isset($publicHelpDiscovery))
  @section('initial-content')
    {!! $publicHelpDiscovery !!}
  @endsection
@elseif (request()->is('contact'))
  @section('initial-content')
    @include('seo.contact-intro')
  @endsection
@elseif (request()->is('/') && isset($sections) && $bootstrapData->get('loaders.landingPage'))
  @php
    $hero = collect($sections)->first(fn ($section) => str_starts_with($section['name'] ?? '', 'hero-'));
  @endphp
  @if ($hero)
    @section('initial-content')
      <main style="max-width:70rem;margin:auto;padding:3rem 1.25rem;font-family:system-ui,sans-serif">
        <h1>{{ $hero['title'] }}</h1>
        <p>{{ $hero['description'] }}</p>
        @unless (settings('registration.disable'))
          <a href="/register" data-creator-cta="home">Create your storefront</a>
        @endunless
        @include('seo.landing-page.creator-discovery')
      </main>
    @endsection
  @endif
@endif

@section('body-end')
  @if (isset($publicPricing) || (isset($sections, $products) && $bootstrapData->get('loaders.landingPage')))
    <noscript>
      <style>#root { display: none; } body { overflow: auto; }</style>
      @if (isset($publicPricing))
        @include ('seo.pricing.content')
      @else
        @include ('seo.landing-page.content')
      @endif
    </noscript>
  @endif
@endsection
