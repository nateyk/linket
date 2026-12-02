@extends ('common::prerender.base')

@section ('head')
  @include ('seo.landing-page.seo-tags')
@endsection

@section ('body')
  <nav aria-label="Main">
    <a href="/hc">Help Center</a>
    <a href="/blog">Blog</a>
    <a href="{{ collect($sections ?? [])->contains('name', 'pricing') ? '#pricing-section' : '/pricing' }}">Pricing</a>
    <a href="/contact">Contact</a>
  </nav>
  @php
    $seen = [];
  @endphp
  @foreach ($sections ?? [] as $section)
    @php
      $label = ($section['title'] ?? '') ?: (($section['badge'] ?? '') ?: $section['name']);
      $normalized = \Normalizer::normalize(mb_strtolower($label), \Normalizer::FORM_KD);
      $normalized = preg_replace('/[\x{0300}-\x{036f}]/u', '', $normalized);
      $slug = trim(preg_replace('/[^a-z0-9]+/', '-', $normalized), '-');
      $anchor = $section['name'] === 'pricing' ? '' : $slug;
      for ($suffix = 2; $anchor !== '' && isset($seen[$anchor]); $suffix++) {
          $anchor = $slug.'-'.$suffix;
      }
      $seen[$anchor] = true;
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
          <section>
            @if (!empty($section['badge']))
              <span>{{ $section['badge'] }}</span>
            @endif
            @if (!empty($section['title']))
              <h2>{{ $section['title'] }}</h2>
            @endif
            @if (!empty($section['description']))
              <p>{{ $section['description'] }}</p>
            @endif
            @foreach ($section['questions'] ?? [] as $question)
              <h3>{{ $question['question'] }}</h3>
              <p>{{ $question['answer'] }}</p>
            @endforeach
          </section>
        @elseif ($section['name'] === 'cta-simple-centered')
          <section>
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
        @elseif ($section['name'] === 'footer')
          @include ('seo.landing-page.footer')
        @endif
    </div>
  @endforeach
@endsection
