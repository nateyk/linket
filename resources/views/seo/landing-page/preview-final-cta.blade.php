<section class="creator-showcase-final">
  @if (!empty($section['showcaseImage']['src']))
    <div class="creator-showcase-final-frame" aria-hidden="true" inert>
      @include('seo.landing-page.preview-image', ['media' => $section['showcaseImage'], 'mediaAlt' => $section['imageAlt'] ?? '', 'mediaClasses' => 'block h-auto w-full'])
    </div>
  @elseif (($section['presentation'] ?? '') === 'starfield' && $showcase)
    <div class="creator-showcase-final-frame" aria-hidden="true" inert>
      @include('seo.landing-page.preview-storefront-demo', ['previewVariant' => 'hero', 'lazyDemo' => true])
    </div>
  @endif
  <div class="creator-showcase-heading">
    @if (!empty($section['title'])) <h2>{{ __($section['title']) }}</h2> @endif
    @if (!empty($section['description'])) <p>{{ __($section['description']) }}</p> @endif
  </div>
  @if (!empty($section['buttons']))
    <div class="creator-showcase-actions">
      @foreach ($section['buttons'] as $button)
        @include('seo.landing-page.preview-button')
      @endforeach
    </div>
  @endif
</section>
