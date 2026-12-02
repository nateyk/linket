@extends('seo.public-guide-layout')

@section('styles')
    <style>
        :root {
            --feature-surface: #f3f7fc;
            --feature-border: #dce1ea;
        }
        body { max-width: 70rem; }
        header { position: relative; gap: .5rem; font-size: .95rem; }
        header > a { text-decoration: none; }
        header > a:hover { text-decoration: underline; }
        .feature-logo { display: block; width: auto; max-width: 7rem; height: 2rem; object-fit: contain; }
        .feature-menu summary { display: flex; align-items: center; gap: .45rem; padding: .4rem; cursor: pointer; font-weight: 600; }
        .feature-menu summary::-webkit-details-marker { display: none; }
        .feature-menu summary::after { content: ''; width: .36rem; height: .36rem; border: solid currentColor; border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
        .feature-menu[open] summary::after { transform: rotate(225deg); }
        .feature-menu-panel {
            position: absolute;
            inset: 100% 0 auto;
            z-index: 1;
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: .75rem;
            padding: 1rem;
            border: 1px solid var(--feature-border);
            border-radius: .75rem;
            background: white;
        }
        .feature-menu-panel strong { display: block; padding-inline: .5rem; font-size: .85rem; }
        .feature-menu-panel ul { display: grid; gap: .2rem; padding: 0; margin: .4rem 0 0; list-style: none; }
        .feature-menu-panel li { margin: 0; }
        .feature-menu-panel a { display: block; padding: .35rem .5rem; border-radius: .4rem; color: inherit; text-decoration: none; }
        .feature-menu-panel a:hover, .feature-menu-panel a:focus-visible { background: var(--feature-surface); }
        .feature-hero {
            display: grid;
            align-items: center;
            gap: 2rem;
            padding: clamp(2.5rem, 7vw, 6rem) 0;
        }
        .feature-hero h1 { margin: 0 0 1rem; max-width: 18ch; font-size: clamp(2.5rem, 6vw, 4rem); }
        .feature-hero p { max-width: 50ch; font-size: 1.16rem; }
        .feature-language { display: inline-block; margin: 0 0 1rem; font-size: .9rem; }
        .feature-hero .start, .feature-footer .start { font-weight: 600; text-decoration: none; }
        .feature-media {
            display: grid;
            align-items: center;
            min-width: 0;
            padding: clamp(1rem, 3vw, 2rem);
            border: 1px solid var(--feature-border);
            border-radius: 1rem;
            background: var(--feature-surface);
        }
        .feature-media img { display: block; width: 100%; height: auto; border-radius: .5rem; }
        .feature-media ul { padding: 0; margin: 1rem 0 0; list-style: none; }
        .feature-media li { margin: 0; padding: .75rem 0; border-top: 1px solid var(--feature-border); }
        .feature-body { max-width: 43rem; margin-inline: auto; padding: 0 0 2rem; overflow-wrap: anywhere; }
        .feature-body h2 { margin-top: 2rem; font-size: clamp(1.45rem, 3vw, 2rem); }
        .feature-body h3 { margin-bottom: .3rem; font-size: 1.07rem; }
        .feature-body img { max-width: 100%; height: auto; }
        .feature-related ul { display: grid; gap: 1rem; padding: 0; list-style: none; }
        .feature-related li { margin: 0; }
        .feature-related a { display: block; height: 100%; box-sizing: border-box; padding: 1rem; border: 1px solid var(--feature-border); border-radius: .75rem; text-decoration: none; }
        .feature-related a:hover strong { text-decoration: underline; }
        .feature-related span { display: block; margin-top: .3rem; color: #172033; }
        .feature-footer { margin-top: 3rem; padding: 2rem; background: var(--feature-surface); border-radius: 1rem; text-align: center; }
        .feature-footer h2 { margin-top: 0; }
        @media (min-width: 50rem) {
            .feature-hero { grid-template-columns: 1.1fr 1fr; }
            .feature-related ul { grid-template-columns: repeat(3, minmax(0, 1fr)); }
            .feature-menu { position: relative; }
            .feature-menu-panel { inset: 100% auto auto 50%; width: 24rem; transform: translateX(-50%); }
        }
    </style>
@endsection

@section('guide-brand')
    <picture>
        <source media="(max-width: 35rem)" srcset="{{ asset(settings('branding.logo_dark_mobile') ?: 'images/mobile-logo-dark.svg') }}" />
        <img class="feature-logo" src="{{ asset(settings('branding.logo_dark') ?: 'images/logo-dark.svg') }}" alt="Linket" />
    </picture>
@endsection

@section('guide-pricing-label', 'Pricing')

@section('guide-navigation')
    <details class="feature-menu">
        <summary>Features</summary>
        <div class="feature-menu-panel">
            @foreach (config('feature-page-links') as $group => $entries)
                <div>
                    <strong>{{ ucfirst($group) }}</strong>
                    <ul>
                        @foreach ($entries as $entry)
                            <li>
                                <a href="{{ $urls->platform('features/'.$entry['slug']) }}">{{ $entry['label'] }}</a>
                            </li>
                        @endforeach
                    </ul>
                </div>
            @endforeach
        </div>
    </details>
@endsection

@section('content')
    <section class="feature-hero" aria-labelledby="feature-title">
        <div>
            @if ($alternateLanguages)
                <a class="feature-language" lang="am" hreflang="am" href="{{ $alternateLanguages['am'] }}">በአማርኛ ያንብቡ</a>
            @endif
            <h1 id="feature-title">{{ $title }}</h1>
            <p>{{ $description }}</p>
            @unless (settings('registration.disable'))
                <a class="start" href="{{ $urls->platform('register') }}">Create your storefront</a>
            @endunless
        </div>
        @if (!empty($page['image']))
            <div class="feature-media">
                <img src="{{ $urls->platform($page['image']) }}" alt="{{ $page['image_alt'] }}" />
            </div>
        @elseif (!empty($page['overview']))
            <div class="feature-media">
                <strong>{{ $page['overview']['title'] }}</strong>
                <ul>
                    @foreach ($page['overview']['items'] as $item)
                        <li>{{ $item }}</li>
                    @endforeach
                </ul>
            </div>
        @endif
    </section>

    <div class="feature-body">
        @if ($body !== '')
            {!! $body !!}
        @else
            @include('seo.creator-feature-body', ['featureBodyOnly' => true])
        @endif
    </div>

    <nav class="feature-related" aria-labelledby="feature-related-title">
        <h2 id="feature-related-title">Explore more Linket features</h2>
        <ul>
            @foreach ($related as $entry)
                <li>
                    <a href="{{ $urls->platform('features/'.$entry['slug']) }}">
                        <strong>{{ $entry['label'] }}</strong>
                        <span>{{ $entry['description'] }}</span>
                    </a>
                </li>
            @endforeach
        </ul>
    </nav>

    @unless (settings('registration.disable'))
        <section class="feature-footer" aria-labelledby="feature-footer-title">
            <h2 id="feature-footer-title">Start with your first offer</h2>
            <a class="start" href="{{ $urls->platform('register') }}">Create your storefront</a>
        </section>
    @endunless
@endsection
