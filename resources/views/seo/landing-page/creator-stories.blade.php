@php
  // Match publishableCreatorStories and safeStorefrontPath in the landing UI.
  $stories = collect($section['stories'] ?? [])->filter(
      fn ($story) => ($story['approved'] ?? null) === true
          && is_string($story['creatorName'] ?? null)
          && preg_match('/[^\s\x{FEFF}]/u', $story['creatorName'])
          && is_string($story['image']['src'] ?? null)
          && $story['image']['src'] !== ''
          && is_string($story['storefrontPath'] ?? null)
          && preg_match('~^/[a-zA-Z0-9][a-zA-Z0-9/_-]*$~D', $story['storefrontPath'])
  );
@endphp
@if ($stories->isNotEmpty())
  <section>
    @if (!empty($section['badge']))
      <p>{{ $section['badge'] }}</p>
    @endif
    @if (!empty($section['title']))
      <h2>{{ $section['title'] }}</h2>
    @endif
    @if (!empty($section['description']))
      <p>{{ $section['description'] }}</p>
    @endif
    @foreach ($stories as $story)
      <article>
        <img src="{{ $story['image']['src'] }}" alt="{{ ($story['imageAlt'] ?? '') ?: 'Storefront preview for '.$story['creatorName'] }}" loading="lazy">
        <h3>{{ $story['creatorName'] }}</h3>
        @if (!empty($story['role']))
          <p>{{ $story['role'] }}</p>
        @endif
        @if (trim($story['quote'] ?? '') !== '')
          <blockquote>“{{ trim($story['quote']) }}”</blockquote>
        @endif
        <a href="{{ $story['storefrontPath'] }}">View storefront</a>
      </article>
    @endforeach
  </section>
@endif
