@extends('common::framework')

@if (isset($publicHelpDiscovery))
  @section('initial-content')
    {!! $publicHelpDiscovery !!}
  @endsection
@elseif (request()->is('contact'))
  @section('initial-content')
    @include('seo.contact-intro')
  @endsection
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
