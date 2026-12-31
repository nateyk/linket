@php
  $image = $hero['image'] ?? [];
  $creator = ($hero['presentation'] ?? '') === 'creator';
  $heroShowcase = ($hero['name'] ?? '') === 'hero-split-with-screenshot'
      && $creator && !empty($hero['showStorefrontPreview']) && !empty($hero['showcaseLayout']);
  $centered = $hero['name'] !== 'hero-split-with-screenshot';
  $backgroundImage = $hero['name'] === 'hero-with-background-image';
  $collage = !$centered && $creator && empty($hero['deviceMockup'])
      && !empty($hero['supportingImages'][0]['src']) && !empty($hero['supportingImages'][1]['src']);
@endphp
@if ($heroShowcase)
  @include('seo.landing-page.creator-showcase-hero')
@else
  <section class="home-preview-hero relative isolate overflow-hidden bg-background text-foreground {{ !empty($hero['forceDarkMode']) ? 'dark' : '' }} {{ !empty($hero['showAsPanel']) ? 'm-2 rounded-card border border-border' : '' }}">
    @if ($backgroundImage && !empty($image['src']))
      <img src="{{ $imageUrl($image['src']) }}" alt="" class="absolute inset-0 -z-10 size-full object-cover" fetchpriority="{{ $index === 0 ? 'high' : 'auto' }}">
    @endif
    <div @class([
      'mx-auto grid max-w-7xl items-center gap-8 px-5 py-14 sm:gap-10 sm:px-6 sm:py-20 lg:gap-12 lg:px-8 lg:py-24',
      'lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]' => !$centered && !empty($image['src']) && !$collage,
      'lg:grid-cols-2' => $collage,
      'text-center' => $centered,
    ])>
      <div class="mx-auto w-full min-w-0 max-w-2xl {{ !$centered ? 'lg:mx-0' : '' }}">
        @if (!empty($hero['badge']))
          <div class="mt-2 w-fit rounded-badge bg-primary/10 px-3 py-1.5 text-sm/6 font-medium text-primary ring-1 ring-primary/10 ring-inset {{ $centered ? 'mx-auto' : '' }}">{{ __($hero['badge']) }}</div>
        @endif
        @if (!empty($hero['title']))
          <h1 class="mt-5 text-4xl leading-[1.08] font-bold text-balance sm:text-5xl xl:text-6xl {{ $centered ? 'mx-auto' : 'max-w-xl' }}">{{ __($hero['title']) }}</h1>
        @endif
        @if (!empty($hero['description']))
          <p class="mt-5 max-w-lg text-base/7 text-muted-foreground sm:text-lg/8 {{ $centered ? 'mx-auto' : '' }}">{{ __($hero['description']) }}</p>
        @endif
        @if (!empty($hero['buttons']))
          <div class="mt-8 flex flex-wrap items-center gap-3 max-sm:[&>a]:w-full [&>a]:min-h-12 [&>a]:px-5 {{ $centered ? 'justify-center' : '' }}">
            @foreach ($hero['buttons'] as $button)
              @include('seo.landing-page.preview-button')
            @endforeach
          </div>
        @elseif (!empty($hero['showSearchBarSlot']) && !settings('registration.disable'))
          <a href="/register" data-creator-cta="home" class="mt-8 inline-flex min-h-12 items-center justify-center rounded-button bg-primary px-5 font-medium text-primary-foreground max-sm:w-full">{{ __('Create your storefront') }}</a>
        @endif
      </div>
      @if (!empty($image['src']) && !$backgroundImage)
        <div class="relative isolate mx-auto w-full min-w-0 max-w-2xl lg:max-w-none">
          <div class="absolute inset-[6%_4%] -z-10 rounded-full bg-primary/15 blur-3xl dark:bg-primary/20"></div>
          <img src="{{ $imageUrl($image['src']) }}" alt="{{ $hero['imageAlt'] ?? '' }}"
            width="{{ $image['width'] ?? 1280 }}" height="{{ $image['height'] ?? 880 }}"
            fetchpriority="{{ $index === 0 ? 'high' : 'auto' }}" class="block h-auto w-full object-contain">
          @if ($collage)
            <div class="mt-4 grid grid-cols-2 gap-3">
              @foreach (array_slice($hero['supportingImages'], 0, 2) as $support)
                @include('seo.landing-page.preview-image', ['media' => $support, 'mediaAlt' => '', 'mediaClasses' => 'block h-auto w-full object-contain'])
              @endforeach
            </div>
          @endif
        </div>
      @endif
    </div>
  </section>
@endif
