@php
  $creator = ($section['presentation'] ?? '') === 'creator';
  $checkout = ($section['mediaVariant'] ?? '') === 'checkout';
  $stockStorefront = !$checkout && empty($section['mobileImage']['src'])
      && ($section['image']['src'] ?? '') === 'images/landing/creator-storefront.svg';
  $stockCheckout = $checkout && ($section['image']['src'] ?? '') === 'images/landing/creator-checkout.svg';
@endphp
<section class="{{ $showcase && $creator ? ($checkout ? 'creator-showcase-checkout' : 'dark creator-showcase-storefront') : 'home-preview-generic' }} {{ !empty($section['forceDarkMode']) ? 'dark' : '' }}">
  <div class="creator-showcase-heading">
    @if (!empty($section['badge'])) <p class="creator-showcase-eyebrow">{{ __($section['badge']) }}</p> @endif
    @if (!empty($section['title'])) <h2>{{ __($section['title']) }}</h2> @endif
    @if (!empty($section['description'])) <p>{{ __($section['description']) }}</p> @endif
  </div>
  @if (!empty($section['image']['src']))
    <div class="creator-showcase-storefront-frame">
      @if ($showcase && $stockStorefront)
        <div class="light">@include('seo.landing-page.preview-storefront-demo', ['previewVariant' => 'grid'])</div>
      @elseif ($showcase && $stockCheckout)
        @include('seo.landing-page.preview-checkout-demo')
      @elseif ($showcase)
        @include('seo.landing-page.preview-feature-artwork')
      @else
        @include('seo.landing-page.preview-image', ['media' => $section['image'], 'mediaAlt' => $section['imageAlt'] ?? '', 'mediaClasses' => 'home-preview-feature-image'])
      @endif
    </div>
  @endif
  @if (!empty($section['features']))
    <div class="creator-showcase-feature-list">
      @foreach ($section['features'] as $feature)
        <div>
          <h3>{{ __($feature['title']) }}</h3>
          <p>{{ __($feature['description'] ?? '') }}</p>
        </div>
      @endforeach
    </div>
  @endif
</section>
