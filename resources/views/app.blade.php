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
    @section(auth()->guest() ? 'home-preview' : 'initial-content')
      @php
        $image = $hero['image'] ?? [];
        $creator = ($hero['presentation'] ?? '') === 'creator';
        $showcase = ($sections[0]['name'] ?? '') === 'hero-split-with-screenshot'
          && ($sections[0]['presentation'] ?? '') === 'creator'
          && ($sections[0]['showStorefrontPreview'] ?? false) === true
          && ($sections[0]['showcaseLayout'] ?? false) === true;
        $collage = $creator && empty($hero['deviceMockup'])
          && !empty($hero['supportingImages'][0]['src']) && !empty($hero['supportingImages'][1]['src']);
        $scheme = $_COOKIE['be-color-scheme'] ?? null;
        if (!in_array($scheme, ['light', 'dark'], true)) {
            $scheme = settings('themes.default_scheme') ?? 'system';
        }
        $imageUrl = static function ($src) {
            $path = ltrim($src, '/');
            if (str_starts_with($path, 'images/')) {
                $version = preg_match('~^images/(?:mobile-)?logo-(dark|light)\.(svg|png)$~', $path) ? '?v=linket-blue-600' : '';
                return rtrim(config('app.public_images_url') ?: 'https://media.link.et', '/').'/'.$path.$version;
            }
            return asset($src);
        };
      @endphp
      @guest
        <script>
          (() => {
            const scheme = @json($scheme);
            const dark = scheme === 'dark' || (scheme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
            document.documentElement.classList.toggle('dark', dark);
            document.documentElement.classList.toggle('light', !dark);
          })();
        </script>
      @endguest
      <div data-home-preview @if ($showcase) data-landing-design="creator-showcase" @endif class="min-h-screen bg-background text-foreground">
        @include('seo.landing-page.preview-header')
        <main>
          @if ($showcase)
            @include('seo.landing-page.creator-showcase-hero')
          @else
          <div @class([
            'mx-auto grid max-w-7xl items-center gap-8 overflow-hidden px-5 py-14 sm:gap-10 sm:px-6 sm:py-20 lg:gap-12 lg:px-8 lg:py-24',
            'lg:grid-cols-[minmax(0,9fr)_minmax(0,11fr)]' => !empty($image['src']) && !$collage,
            'lg:grid-cols-2' => $collage,
          ])>
            <div class="mx-auto w-full min-w-0 max-w-2xl lg:mx-0">
              @if (!empty($hero['badge']))
                <div class="mt-2 w-fit rounded-badge bg-primary/10 px-3 py-1.5 text-sm/6 font-medium text-primary ring-1 ring-primary/10 ring-inset">{{ $hero['badge'] }}</div>
              @endif
              <h1 class="mt-5 max-w-xl text-4xl leading-[1.08] font-bold text-balance sm:text-5xl xl:text-6xl">{{ $hero['title'] }}</h1>
              <p class="mt-5 max-w-lg text-base/7 text-muted-foreground sm:text-lg/8">{{ $hero['description'] }}</p>
              @if (!empty($hero['buttons']))
                <div class="mt-8 flex flex-wrap items-center gap-3 max-sm:[&>a]:w-full [&>a]:min-h-12 [&>a]:px-5">
                  @foreach ($hero['buttons'] as $button)
                    @include('seo.landing-page.preview-button')
                  @endforeach
                </div>
              @elseif (!empty($hero['showSearchBarSlot']) && !settings('registration.disable'))
                <a href="/register" data-creator-cta="home" class="mt-8 inline-flex min-h-12 items-center justify-center rounded-button bg-primary px-5 font-medium text-primary-foreground max-sm:w-full">{{ __('Create your storefront') }}</a>
              @endif
            </div>
            @if (!empty($image['src']))
              <div class="relative isolate mx-auto w-full min-w-0 max-w-2xl lg:max-w-none">
                <div class="absolute inset-[6%_4%] -z-10 rounded-full bg-primary/15 blur-3xl dark:bg-primary/20"></div>
                <img src="{{ $imageUrl($image['src']) }}" alt="{{ $hero['imageAlt'] ?? '' }}"
                     width="{{ $image['width'] ?? 1280 }}" height="{{ $image['height'] ?? 880 }}"
                     fetchpriority="high" class="block h-auto w-full object-contain">
              </div>
            @endif
          </div>
          @endif
          <div class="creator-home-fallback">
            @include('seo.landing-page.content', ['previewBelowHero' => true])
          </div>
        </main>
        @if (collect($sections)->contains('name', 'footer'))
          @include('seo.landing-page.preview-footer')
        @endif
      </div>
      @guest
        @include('seo.landing-page.preview-behavior')
      @endguest
    @endsection
  @endif
@endif

@section('body-end')
  @if (isset($publicPricing) || (!View::hasSection('home-preview') && isset($sections, $products) && $bootstrapData->get('loaders.landingPage')))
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
