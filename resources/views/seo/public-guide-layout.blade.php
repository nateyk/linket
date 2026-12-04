<!doctype html>
@php
  $guideLanguage ??= 'en';
  app()->setLocale($guideLanguage);
  $bootstrapData = app(\Common\Core\Bootstrap\BootstrapData::class)->init();
@endphp
<html lang="{{ $guideLanguage ?? 'en' }}" dir="{{ $bootstrapData->get('i18n.direction') }}" @class(['dark' => $bootstrapData->initialTheme->is_dark, 'light' => ! $bootstrapData->initialTheme->is_dark, 'radius-' . ($bootstrapData->initialTheme->radius ?? 'default')])>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="{{ $bootstrapData->initialTheme->getHtmlThemeColor() }}">
  @if ($fontFamily = $bootstrapData->initialTheme->getFontFamily())
    @if ($bootstrapData->initialTheme->isGoogleFont())
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family={{ $fontFamily }}:wght@400;500;600;700&display=swap" rel="stylesheet">
    @endif
  @endif
  @foreach ($bootstrapData->cssThemes as $theme)
    <style>.{{ $theme->is_dark ? 'dark' : 'light' }} { {!! $theme->getCssVariables() !!} }</style>
  @endforeach
  @include('seo.partials.public-meta', $pageMeta)
  @foreach ($alternateLanguages ?? [] as $language => $alternateUrl)
    <link rel="alternate" hreflang="{{ $language }}" href="{{ $alternateUrl }}">
  @endforeach
  <style>
    :root {
      --guide-background: var(--be-background, #fff);
      --guide-foreground: var(--be-foreground, #172033);
      --guide-muted: var(--be-muted-foreground, #586174);
      --guide-border: var(--be-border, #dce1ea);
      --guide-accent: var(--be-primary, #0049cc);
      --guide-surface: var(--be-muted, #f3f7fc);
    }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 0 1.25rem 4rem; color: var(--guide-foreground); background: var(--guide-background); font: 1.0625rem/1.65 var(--be-font-family, system-ui), sans-serif; }
    #public-header-root { position: sticky; top: 0; z-index: 50; min-height: 4rem; margin-inline: -1.25rem; }
    a { color: var(--guide-accent); text-underline-offset: .2em; }
    a:focus-visible, summary:focus-visible { outline: 2px solid var(--guide-accent); outline-offset: 3px; }
    .public-guide-main { width: 100%; max-width: 46rem; margin-inline: auto; }
    .public-guide-main--wide { max-width: 70rem; }
    h1 { margin-top: 1.5em; font-size: clamp(2rem, 6vw, 3.2rem); letter-spacing: -.03em; line-height: 1.12; }
    h2 { margin: 1.75em 0 .5em; font-size: 1.4rem; line-height: 1.3; }
    p { margin: 0 0 1.4em; }
    main > p:first-of-type { font-size: 1.25rem; }
    .start { display: inline-block; padding: .65rem 1rem; border-radius: .6rem; background: var(--guide-accent); color: white; }
    main nav { margin-top: 3rem; border-top: 1px solid var(--guide-border); }
    li { margin: .6rem 0; }
  </style>
  @yield('styles')
  <script>
    window.bootstrapData = {!! json_encode($bootstrapData->get(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE) !!};
  </script>
  @viteReactRefresh
  @vite('resources/client/public-header.tsx')
</head>
<body>
  <div id="public-header-root" class="root"></div>
  <main class="public-guide-main @yield('main-class')">
    @yield('content')
  </main>
</body>
</html>
