<!doctype html>
@php
  $guideLanguage ??= 'en';
  app()->setLocale($guideLanguage);
  $bootstrapData = app(\Common\Core\Bootstrap\BootstrapData::class)->init();
  // The explicitly localized guide has a usable header even when an
  // existing installation has not yet imported the new curated UI strings.
  // Keep administrator-translated values; this does not write settings.
  if ($guideLanguage === 'am') {
      $catalog = json_decode(file_get_contents(resource_path('amharic-translations.json')), true, flags: JSON_THROW_ON_ERROR);
      $locales = collect($bootstrapData->get('i18n.locales'));
      if (!$locales->contains('language', 'am')) {
          $locales->push(['language' => 'am', 'name' => 'አማርኛ', 'direction' => 'ltr', 'lines' => []]);
      }
      $bootstrapData->set('i18n.locales', $locales->map(function (array $locale) use ($catalog) {
          if ($locale['language'] === 'am') {
              $custom = array_filter($locale['lines'] ?? [], fn ($value, $source) => $value !== $source && $value !== '', ARRAY_FILTER_USE_BOTH);
              $locale['lines'] = array_replace($catalog, $custom);
          }
          return $locale;
      })->values());
  }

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
      <link href="https://fonts.googleapis.com/css2?family={{ $fontFamily }}:wght@400;500;600;700&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
      <noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family={{ $fontFamily }}:wght@400;500;600;700&display=swap"></noscript>
    @endif
  @endif
  @foreach ($bootstrapData->cssThemes as $theme)
    <style>.{{ $theme->is_dark ? 'dark' : 'light' }} { {!! $theme->getCssVariables() !!} }</style>
  @endforeach
  @include('seo.partials.public-meta', $pageMeta)
  @php
    $guideSchema = \Common\Core\Prerender\SafeJsonLd::encode([
      '@context' => 'https://schema.org',
      '@graph' => [
        ['@type' => 'WebPage', '@id' => $pageMeta['canonical'].'#webpage',
          'url' => $pageMeta['canonical'], 'name' => $pageMeta['title'],
          'description' => $pageMeta['description'], 'inLanguage' => $guideLanguage],
        ['@type' => 'BreadcrumbList', 'itemListElement' => [
          ['@type' => 'ListItem', 'position' => 1, 'name' => 'Linket', 'item' => $urls->platform()],
          ['@type' => 'ListItem', 'position' => 2, 'name' => $pageMeta['title'], 'item' => $pageMeta['canonical']],
        ]],
      ],
    ]);
  @endphp
  <script type="application/ld+json">{!! $guideSchema !!}</script>
  @include('seo.partials.creator-analytics')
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
    /* Keep editorial styles inside the article, never in the shared React
       header or its body-mounted overlays. Unlayered link rules override
       Tailwind utilities even when the component has explicit color classes. */
    body { margin: 0; color: var(--guide-foreground); background: var(--guide-background); }
    #public-header-root { position: sticky; top: 0; z-index: 50; min-height: 4rem; }
    .public-guide-main {
      box-sizing: border-box;
      width: calc(100% - 2.5rem);
      max-width: 46rem;
      margin-inline: auto;
      padding-bottom: 4rem;
      font: 1.0625rem/1.65 var(--be-font-family, system-ui), sans-serif;
    }
    .public-guide-main--wide { max-width: 70rem; }
    .public-guide-main:lang(am) { font-family: var(--be-font-family, system-ui), "Noto Sans Ethiopic", "Abyssinica SIL", Nyala, sans-serif; line-height: 1.6; }
    .public-guide-main * { box-sizing: border-box; }
    .public-guide-main a { color: var(--guide-accent); text-underline-offset: .2em; }
    .public-guide-main :is(a, summary):focus-visible { outline: 2px solid var(--guide-accent); outline-offset: 3px; }
    .public-guide-main h1 { margin-top: 1.5em; font-size: clamp(2rem, 6vw, 3.2rem); letter-spacing: -.03em; line-height: 1.12; }
    .public-guide-main h2 { margin: 1.75em 0 .5em; font-size: 1.4rem; line-height: 1.3; }
    .public-guide-main p { margin: 0 0 1.4em; }
    .public-guide-main > p:first-of-type { font-size: 1.25rem; }
    .public-guide-main .start { display: inline-block; padding: .65rem 1rem; border-radius: .6rem; background: var(--guide-accent); color: var(--be-primary-foreground, white); }
    .public-guide-main nav { margin-top: 3rem; border-top: 1px solid var(--guide-border); }
    .public-guide-main li { margin: .6rem 0; }
  </style>
  @yield('styles')
  <script>
    window.bootstrapData = {!! json_encode($bootstrapData->get(), JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE) !!};
  </script>
  @viteReactRefresh
  @vite('resources/client/public-header-entry.ts')
</head>
<body>
  <div id="public-header-root" class="root"></div>
  <main class="public-guide-main @yield('main-class')">
    @yield('content')
  </main>
</body>
</html>
