  @php
    $seen = $anchors = $links = [];
    $previewBelowHero = $previewBelowHero ?? false;
  @endphp
  @foreach ($sections ?? [] as $index => $section)
    @php
      $label = ($section['title'] ?? '') ?: (($section['badge'] ?? '') ?: $section['name']);
      $normalized = \Normalizer::normalize(mb_strtolower($label), \Normalizer::FORM_KD);
      $normalized = preg_replace('/[\x{0300}-\x{036f}]/u', '', $normalized);
      $slug = trim(preg_replace('/[^a-z0-9]+/', '-', $normalized), '-');
      $anchor = match (true) {
          $section['name'] === 'pricing' => '',
          $section['name'] === 'creator-stories' => 'real-creators-real-storefronts',
          $section['name'] === 'features-grid' && ($section['presentation'] ?? '') === 'journey' => 'from-your-first-idea-to-your-first-sale',
          default => $slug,
      };
      $slug = $anchor;
      for ($suffix = 2; $anchor !== '' && isset($seen[$anchor]); $suffix++) {
          $anchor = $slug.'-'.$suffix;
      }
      $seen[$anchor] = true;
      $anchors[$index] = $anchor;
      $title = strtolower($section['title'] ?? '');
      $variant = $section['mediaVariant'] ?? '';
      $link = match ($section['name']) {
          'creator-stories' => trim(view('seo.landing-page.creator-stories', compact('section'))->render()) !== ''
              ? 'Creator Stories' : null,
          'features-grid' => match ($section['presentation'] ?? '') {
              'journey' => 'How It Works',
              'catalog' => null,
              default => $label,
          },
          'feature-with-screenshot' => match (true) {
              $variant === 'browser', str_contains($title, 'storefront'), str_contains($title, 'bio page') => null,
              $variant === 'checkout', str_contains($title, 'checkout') => null,
              default => $label,
          },
          default => null,
      };
      if ($anchor !== '' && $link !== null) {
          $links[$anchor] = in_array($link, $links, true) ? $label : $link;
      }
    @endphp
  @endforeach
  @if ($previewBelowHero)
    @include('seo.landing-page.preview-sections')
  @else
  @unless ($previewBelowHero)
  <nav aria-label="Main">
    @foreach (config('feature-page-links') as $group)
      @foreach ($group as $feature)
        <a href="/features/{{ $feature['slug'] }}">{{ $feature['label'] }}</a>
      @endforeach
    @endforeach
    @foreach ($links as $target => $text)
      <a href="#{{ $target }}">{{ $text }}</a>
    @endforeach
    <a href="/hc">Help Center</a>
    <a href="/blog">Blog</a>
    <a href="{{ collect($sections ?? [])->contains('name', 'pricing') ? '#pricing-section' : '/pricing' }}">Pricing</a>
    <a href="/contact">Contact</a>
  </nav>
  <main>
  @endunless
  @foreach ($sections ?? [] as $index => $section)
    @continue($section['name'] === 'footer' || ($previewBelowHero && str_starts_with($section['name'], 'hero-')))
    @php
      $anchor = $anchors[$index];
    @endphp
    <div @if ($anchor !== '') id="{{ $anchor }}" @endif>
        @if ($section['name'] === 'hero-split-with-screenshot' ||
          $section['name'] === 'hero-with-background-image' ||
          $section['name'] === 'hero-simple-centered')
          <section>
            @if (isset($section['badge']))
              <span>{{ $section['badge'] }}</span>
            @endif

            <h1>{{ $section['title'] }}</h1>
            <p>{{ $section['description'] }}</p>
            @if (isset($section['buttons']))
              @foreach ($section['buttons'] as $button)
                @isset ($button['action'])
                  <a href="{{ $button['action'] }}"> {{ $button['label'] }} </a>
                @endisset
              @endforeach
            @endif
          </section>
        @elseif ($section['name'] === 'features-grid')
          <section>
            @if (isset($section['badge']))
              <span>{{ $section['badge'] }}</span>
            @endif

            <h2>{{ $section['title'] }}</h2>
            <p>{{ $section['description'] }}</p>
            @if (isset($section['features']))
              <ul>
                @foreach ($section['features'] as $feature)
                  <li>
                    <h3>{{ $feature['title'] }}</h3>
                    <p>{{ $feature['description'] }}</p>
                    @if ($previewBelowHero && !empty($feature['image']['src']))
                      <img src="{{ $imageUrl($feature['image']['src']) }}" alt="" loading="lazy" decoding="async"
                        @if (!empty($feature['image']['width'])) width="{{ $feature['image']['width'] }}" @endif
                        @if (!empty($feature['image']['height'])) height="{{ $feature['image']['height'] }}" @endif>
                    @endif
                  </li>
                @endforeach
              </ul>
            @endif
          </section>
        @elseif ($section['name'] === 'feature-with-screenshot')
          <section>
            @if (isset($section['badge']))
              <span>{{ $section['badge'] }}</span>
            @endif

            <h2>{{ $section['title'] }}</h2>
            <p>{{ $section['description'] }}</p>
            @if (isset($section['features']))
              <ul>
                @foreach ($section['features'] as $feature)
                  <li>
                    <h3>{{ $feature['title'] }}</h3>
                    <p>{{ $feature['description'] }}</p>
                  </li>
                @endforeach
              </ul>
            @endif
          </section>
        @elseif ($section['name'] === 'faq')
          @include ('seo.landing-page.faq')
        @elseif ($section['name'] === 'cta-simple-centered')
          <section>
            @if (($section['presentation'] ?? '') === 'starfield' && !empty($section['showcaseImage']['src']))
              <div class="creator-showcase-final-frame" aria-hidden="true">
                <img src="{{ asset($section['showcaseImage']['src']) }}" alt="" loading="lazy" decoding="async" class="block h-auto w-full">
              </div>
            @endif
            <h2>{{ $section['title'] }}</h2>
            <p>{{ $section['description'] }}</p>
            @if (isset($section['buttons']))
              @foreach ($section['buttons'] as $button)
                <a href="{{ $button['action'] }}"> {{ $button['label'] }} </a>
              @endforeach
            @endif
          </section>
        @elseif ($section['name'] === 'creator-stories')
          @include ('seo.landing-page.creator-stories')
        @elseif ($section['name'] === 'pricing')
          <section id="pricing-section">
            <h2>{{ ($section['title'] ?? '') ?: 'Pricing' }}</h2>
            @if (!empty($section['description']))
              <p>{{ $section['description'] }}</p>
            @endif
            @foreach ($products['data'] ?? [] as $plan)
              @continue(!empty($plan['hidden']))
              @include ('seo.landing-page.plan')
            @endforeach
          </section>
        @endif
    </div>
  @endforeach
    @include('seo.landing-page.creator-discovery')
  @unless ($previewBelowHero)
  </main>
  @endunless
  @foreach ($sections ?? [] as $index => $section)
    @if ($section['name'] === 'footer')
      <div @if ($anchors[$index] !== '') id="{{ $anchors[$index] }}" @endif>
        @include ('seo.landing-page.footer')
      </div>
    @endif
  @endforeach
  @endif
