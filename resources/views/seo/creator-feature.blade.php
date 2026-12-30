@extends('seo.public-guide-layout')

@section('styles')
    <style>
        :root {
            --feature-surface: var(--guide-surface);
            --feature-border: var(--guide-border);
        }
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
            min-width: 0;
            overflow: hidden;
            border: 1px solid var(--feature-border);
            border-radius: 1rem;
            background: var(--feature-surface);
        }
        .feature-media img { display: block; width: 100%; height: auto; }
        .feature-media figcaption { padding: .6rem .8rem; font-size: .875rem; color: var(--guide-muted); }
        .feature-body { max-width: 43rem; margin-inline: auto; padding: 0 0 2rem; overflow-wrap: anywhere; }
        .feature-body h2 { margin-top: 2rem; font-size: clamp(1.45rem, 3vw, 2rem); }
        .feature-body h3 { margin-bottom: .3rem; font-size: 1.07rem; }
        .feature-body img { display: block; max-width: 100%; height: auto; border: 1px solid var(--feature-border); border-radius: .75rem; }
        .feature-related ul { display: grid; gap: 1rem; padding: 0; list-style: none; }
        .feature-related li { margin: 0; }
        .feature-related a { display: block; height: 100%; box-sizing: border-box; padding: 1rem; border: 1px solid var(--feature-border); border-radius: .75rem; text-decoration: none; }
        .feature-related a:hover strong { text-decoration: underline; }
        .feature-related span { display: block; margin-top: .3rem; color: var(--guide-muted); }
        .feature-footer { margin-top: 3rem; padding: 2rem; background: var(--feature-surface); border-radius: 1rem; text-align: center; }
        .feature-footer h2 { margin-top: 0; }
        @media (min-width: 50rem) {
            .feature-hero { grid-template-columns: 1.1fr 1fr; }
            .feature-related ul { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        }
    </style>
@endsection

@section('main-class', 'public-guide-main--wide')

@section('content')
    <section class="feature-hero" aria-labelledby="feature-title">
        <div>
            @if ($alternateLanguages)
                <a class="feature-language" lang="am" hreflang="am" href="{{ $alternateLanguages['am'] }}">በአማርኛ ያንብቡ</a>
            @endif
            <h1 id="feature-title">{{ $title }}</h1>
            <p>{{ $description }}</p>
            @unless (settings('registration.disable'))
                <a class="start" data-creator-cta="feature" href="{{ $urls->platform('register') }}">{{ $page['cta'] }}</a>
            @endunless
        </div>
        <figure class="feature-media">
            <img src="{{ $urls->platform($page['image']) }}" alt="{{ $page['image_alt'] }}" width="{{ $page['image_width'] }}" height="{{ $page['image_height'] }}" fetchpriority="high" decoding="async" />
            @if (!empty($page['image_caption']))
                <figcaption>{{ $page['image_caption'] }}</figcaption>
            @endif
        </figure>
    </section>

    <div class="feature-body">
        @if ($body !== '')
            {!! $body !!}
            @foreach ($page['extra_sections'] ?? [] as $heading => $text)
                @unless (str_contains(strip_tags($body), $heading))
                    <h2>{{ $heading }}</h2>
                    <p>{{ $text }}</p>
                @endunless
            @endforeach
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
            <h2 id="feature-footer-title">{{ $page['closing'] }}</h2>
            <a class="start" data-creator-cta="feature" href="{{ $urls->platform('register') }}">{{ $page['cta'] }}</a>
        </section>
    @endunless
@endsection
