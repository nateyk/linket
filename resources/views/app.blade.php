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
    // Match the guest public-home entry predicate. A settings-editor iframe
    // or another application must keep its original in-root loading shell.
    $standaloneHome = auth()->guest()
      && settings('homepage.type') !== 'loginPage'
      && !$bootstrapData->get('is_settings_preview')
      && !request()->boolean('settingsPreview');
  @endphp
  @section($standaloneHome ? 'home-preview' : 'initial-content')
      @php
        $showcase = ($sections[0]['name'] ?? '') === 'hero-split-with-screenshot'
          && ($sections[0]['presentation'] ?? '') === 'creator'
          && ($sections[0]['showStorefrontPreview'] ?? false) === true
          && ($sections[0]['showcaseLayout'] ?? false) === true;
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
          <div class="creator-home-fallback">
            @include('seo.landing-page.content', ['visualHomePreview' => true])
          </div>
        </main>
        @if (collect($sections)->contains('name', 'footer'))
          @include('seo.landing-page.preview-footer')
        @endif
      </div>
      @if ($standaloneHome)
        @include('seo.landing-page.preview-behavior')
      @endif
    @endsection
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
