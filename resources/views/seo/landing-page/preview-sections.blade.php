{{-- The actual first-paint sections are generated from the same resolved
     loader list as React. The crawler/noscript SEO markup remains separate. --}}
@foreach ($sections ?? [] as $index => $section)
  @continue($section['name'] === 'footer')
  <div @if ($anchors[$index] !== '') id="{{ $anchors[$index] }}" @endif @if ($showcase) data-showcase-section="{{ $section['name'] }}" @endif>
    @switch($section['name'])
      @case('hero-split-with-screenshot')
      @case('hero-simple-centered')
      @case('hero-with-background-image')
        @include('seo.landing-page.preview-hero', ['hero' => $section])
        @break
      @case('features-grid')
        @if ($showcase && ($section['presentation'] ?? '') === 'journey')
          @include('seo.landing-page.preview-journey')
        @else
          @include('seo.landing-page.preview-features-grid')
        @endif
        @break
      @case('feature-with-screenshot')
        @include('seo.landing-page.preview-feature')
        @break
      @case('pricing')
        @include('seo.landing-page.preview-pricing')
        @break
      @case('faq')
        @include('seo.landing-page.preview-faq')
        @break
      @case('cta-simple-centered')
        @include('seo.landing-page.preview-final-cta')
        @break
      @case('creator-stories')
        @php $stories = trim(view('seo.landing-page.creator-stories', compact('section'))->render()); @endphp
        @if ($stories !== '')
          <div class="home-preview-generic">{!! $stories !!}</div>
        @endif
        @break
    @endswitch
  </div>
@endforeach
<div class="mx-auto max-w-5xl space-y-4 px-5 py-12 [&_h2]:text-2xl [&_h2]:font-semibold [&_p]:mt-4 [&_p]:text-muted-foreground [&_nav]:mt-4 [&_nav]:grid [&_nav]:gap-3 sm:[&_nav]:grid-cols-2 [&_a]:text-primary [&_a]:underline">
  @include('seo.landing-page.creator-discovery')
</div>
