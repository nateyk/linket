@php
    use Illuminate\Support\Js;
    use Sentry\Laravel\Integration;
@endphp

<!DOCTYPE html>
<html
    lang="{{ $bootstrapData->get('i18n.active') }}"
    dir="{{ $bootstrapData->get('i18n.direction') }}"
    @class ([
        'dark' => $bootstrapData->initialTheme->is_dark,
        'light' => !$bootstrapData->initialTheme->is_dark,
        'is-settings-preview' => $bootstrapData->get('is_settings_preview'),
        'radius-' . ($bootstrapData->initialTheme->radius ?? 'default')
    ])
>
<head>
    <meta charset="UTF-8" data-keep="true" />
    <base href="{{ $htmlBaseUri }}" />

    @foreach ($bootstrapData->cssThemes as $theme)
        <style>
            .{{
                $theme->is_dark
                    ? 'dark'
                    : 'light'
            }} {
                {!! $theme->getCssVariables() !!}
            }
        </style>
    @endforeach

    @if (!empty($privateSeoPage))
        <meta name="robots" content="noindex, nofollow" data-keep="true" />
    @endif

    @if (isset($seoTags))
        {!! $seoTags !!}
    @else
        <title>
            {{
                settings(
                    'branding.site_name',
                )
            }}
        </title>
    @endif

    @if (config('app.service_worker_integrated'))
        <script>
            if ('serviceWorker' in navigator) {
                window.addEventListener('load', () => {
                    navigator.serviceWorker.register('{{ url('sw.js') }}', {
                        scope: '/',
                    });
                });
            }
        </script>
    @endif

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1, maximum-scale=5"
        data-keep="true"
    />
    <link
        rel="icon"
        type="image/svg+xml"
        href="{{ rtrim(config('app.public_images_url', 'https://media.link.et'), '/') . '/favicon.svg' }}"
        media="(prefers-color-scheme: light)"
        data-keep="true"
    />
    <link
        rel="icon"
        type="image/svg+xml"
        href="{{ rtrim(config('app.public_images_url', 'https://media.link.et'), '/') . '/favicon-dark.svg' }}"
        media="(prefers-color-scheme: dark)"
        data-keep="true"
    />
    <link
        rel="icon"
        type="image/x-icon"
        href="{{ rtrim(config('app.public_images_url', 'https://media.link.et'), '/') . '/favicon.ico' }}"
        sizes="any"
        data-keep="true"
    />
    <link
        rel="apple-touch-icon"
        type="image/png"
        sizes="180x180"
        href="{{ rtrim(config('app.public_images_url', 'https://media.link.et'), '/') . '/favicon/apple-touch-icon.png' }}"
        data-keep="true"
    />
    <link rel="manifest" href="{{ url('manifest.json') }}" data-keep="true" />

    <meta
        name="theme-color"
        content="{{ $bootstrapData->initialTheme->getHtmlThemeColor() }}"
        data-keep="true"
    />

    @if ($fontFamily = $bootstrapData->initialTheme->getFontFamily())
        @if ($bootstrapData->initialTheme->isGoogleFont())
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link
                rel="preconnect"
                href="https://fonts.gstatic.com"
                crossorigin
            />
            <link
                href="https://fonts.googleapis.com/css2?family={{ $fontFamily }}:wght@400;500;600;700&display=swap"
                rel="stylesheet" media="print" onload="this.media='all'"
            />
            <noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family={{ $fontFamily }}:wght@400;500;600;700&display=swap" /></noscript>
        @endif
    @endif

    <script>
        window.bootstrapData = {!!
            json_encode(
                $bootstrapData->get(),
                JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE,
            )
        !!};
    </script>

    @if (isset($devCssPath))
        <link rel="stylesheet" href="{{ $devCssPath }}" />
    @endif

    @viteReactRefresh
    @vite ('resources/client/main.tsx')

    @if (file_exists($customCssPath))
        @if ($content = file_get_contents($customCssPath))
            <style>
                {!! $content !!}
            </style>
        @endif
    @endif

    @if (
        file_exists($customHtmlPath) &&
        !request()->is('help', 'help/*', 'hc', 'hc/*')
    )
        @if ($content = file_get_contents($customHtmlPath))
            {!! $content !!}
        @endif
    @endif

    @include('seo.partials.creator-analytics')

    @yield ('head-end')
</head>

<body>
    @hasSection('home-preview')
        @yield('home-preview')
        <div id="root"></div>
    @else
    <div id="root">
        @hasSection('initial-content')
            @yield('initial-content')
        @else
        <div data-app-loading class="flex h-screen w-screen flex-col items-center justify-center gap-4">
            <style>
                [data-app-loading] [data-app-retry] { display: none; }
                [data-app-loading][data-app-load-failed] [data-app-retry] { display: block; }
                [data-app-loading][data-app-load-failed] svg { display: none; }
            </style>
            <div data-app-retry class="space-y-4 px-6 text-center">
                <p role="status">{{ __('The page is taking longer than expected.') }}</p>
                <button type="button" class="rounded-card-sm border border-border px-4 py-2" onclick="window.location.reload()">{{ __('Retry') }}</button>
            </div>
            <svg
                viewBox="0 0 32 32"
                fill="none"
                stroke-width="3"
                class="progress-circle indeterminate h-10 w-10 overflow-hidden"
            >
                <circle
                    cx="16"
                    cy="16"
                    r="13"
                    role="presentation"
                    stroke-dasharray="81.68140899333463 81.68140899333463"
                    stroke-dashoffset="0"
                    transform="rotate(-90 16 16)"
                    class="progress-circle-track"
                ></circle>
                <circle
                    cx="16"
                    cy="16"
                    r="13"
                    role="presentation"
                    stroke-dasharray="81.68140899333463 81.68140899333463"
                    stroke-dashoffset="61.26105674500097"
                    transform="rotate(-90 16 16)"
                    class="progress-circle-fill"
                ></circle>
            </svg>
            <script>
                setTimeout(() => {
                    document.querySelector('[data-app-loading]')?.setAttribute('data-app-load-failed', '');
                }, 15000);
            </script>
        </div>
        @endif
    </div>
    @endif

    @unless (View::hasSection('initial-content') || View::hasSection('home-preview'))
    <noscript>
        You need to have javascript enabled in order to use
        <strong>{{
            config(
                'app.name',
            )
        }}</strong>
        .
    </noscript>
    @endunless

    @yield ('body-end')
</body>
</html>
