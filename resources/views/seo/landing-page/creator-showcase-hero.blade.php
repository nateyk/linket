<section class="creator-showcase-hero">
  <div class="creator-showcase-hero-copy">
    @if (!empty($hero['badge']))
      <p class="creator-showcase-badge">{{ __($hero['badge']) }}</p>
    @endif
    @if (!empty($hero['title']))
      <h1>{{ __($hero['title']) }}</h1>
    @endif
    @if (!empty($hero['description']))
      <p class="creator-showcase-lead">{{ __($hero['description']) }}</p>
    @endif
    @if (!empty($hero['buttons']))
      <div class="creator-showcase-actions">
        @foreach ($hero['buttons'] as $button)
          @include('seo.landing-page.preview-button')
        @endforeach
      </div>
    @endif
    <p class="creator-showcase-caption">{{ __('Digital products · Courses · Services') }}</p>
  </div>
  <div class="creator-showcase-hero-frame">
    @if (!empty($hero['showcaseImage']['src']))
      <figure class="creator-hero-mat">
        <img
          src="{{ $imageUrl($hero['showcaseImage']['src']) }}"
          alt="{{ trim($hero['imageAlt'] ?? '') ?: __('Linket storefront preview') }}"
          @if (!empty($hero['showcaseImage']['width'])) width="{{ $hero['showcaseImage']['width'] }}" @endif
          @if (!empty($hero['showcaseImage']['height'])) height="{{ $hero['showcaseImage']['height'] }}" @endif
          fetchpriority="{{ ($index ?? 0) === 0 ? 'high' : 'auto' }}" decoding="async" class="block h-auto w-full"
        >
      </figure>
    @else
      @include('seo.landing-page.preview-storefront-demo', ['previewVariant' => 'hero'])
    @endif
  </div>
</section>
  <section class="creator-showcase-statement">
    <div>
      <p class="creator-showcase-eyebrow">{{ __('Linket for creators') }}</p>
      <h2>{{ __('One home for everything you sell.') }}</h2>
    </div>
    @if (!empty($hero['buttons'][0]))
      <div class="creator-showcase-actions">
        @include('seo.landing-page.preview-button', ['button' => $hero['buttons'][0]])
      </div>
    @endif
  </section>
