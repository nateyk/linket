<!DOCTYPE html>
<html lang="@yield('language', 'en')">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="google" content="notranslate">
        <base href="{{ $htmlBaseUri }}">

        @php
            $publicImagesUrl = rtrim(config('app.public_images_url', 'https://media.link.et'), '/');
        @endphp
        <link rel="icon" type="image/svg+xml" href="{{ $publicImagesUrl . '/favicon.svg' }}" media="(prefers-color-scheme: light)">
        <link rel="icon" type="image/svg+xml" href="{{ $publicImagesUrl . '/favicon-dark.svg' }}" media="(prefers-color-scheme: dark)">
        <link rel="icon" type="image/x-icon" href="{{ $publicImagesUrl . '/favicon.ico' }}" sizes="any">
        <link rel="icon" type="image/png" href="{{ $publicImagesUrl . '/favicon/favicon-32x32.png' }}" sizes="32x32">
        <link rel="icon" type="image/png" href="{{ $publicImagesUrl . '/favicon/favicon-48x48.png' }}" sizes="48x48">
        <link rel="apple-touch-icon" href="{{ $publicImagesUrl . '/favicon/apple-touch-icon.png' }}" sizes="180x180">
        <link rel="manifest" href="{{ url('manifest.json') }}">
        <meta name="theme-color" content="#2563EB">
        @include('seo.partials.creator-analytics')

        @yield('head')
    </head>

    <body>
        @yield('body')
    </body>
</html>
