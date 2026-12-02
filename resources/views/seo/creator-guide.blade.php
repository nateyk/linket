<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  @include('seo.partials.public-meta', [
    'title' => $page['title'].' | Linket',
    'description' => $page['description'],
    'image' => settings('branding.social_image') ? asset(settings('branding.social_image')) : null,
  ])
  <style>
    body { margin: auto; padding: 0 1.25rem 4rem; max-width: 46rem; color: #172033; font: 1.0625rem/1.65 system-ui, sans-serif; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 1rem 0; border-bottom: 1px solid #dce1ea; }
    a { color: #0049cc; text-underline-offset: .2em; }
    header strong { font-size: 1.4rem; }
    h1 { margin-top: 1.5em; font-size: clamp(2rem, 6vw, 3.2rem); letter-spacing: -.03em; line-height: 1.12; }
    h2 { margin: 1.75em 0 .5em; font-size: 1.4rem; line-height: 1.3; }
    p { margin: 0 0 1.4em; }
    main > p:first-of-type { font-size: 1.25rem; }
    .start { display: inline-block; padding: .65rem 1rem; border-radius: .6rem; background: #0049cc; color: white; }
    nav { margin-top: 3rem; border-top: 1px solid #dce1ea; }
    li { margin: .6rem 0; }
  </style>
</head>
<body>
  <header>
    <a href="{{ $urls->platform() }}"><strong>Linket</strong></a>
    <a href="{{ $urls->platform('pricing') }}">Compare plans</a>
  </header>
  <main>
    <h1>{{ $page['title'] }}</h1>
    <p>{{ $page['description'] }}</p>
    <h2>{{ $page['first'] }}</h2>
    <p>{{ $page['detail'] }}</p>
    <h2>{{ $page['second'] }}</h2>
    <p>{{ $page['guidance'] }}</p>
    <a class="start" href="{{ $urls->platform('register') }}">Create a storefront</a>
    <nav aria-label="Related guides">
      <h2>More creator guides</h2>
      <ul>
        @foreach ($related as $slug => $entry)
          <li><a href="{{ $urls->platform('features/'.$slug) }}">{{ $entry['title'] }}</a></li>
        @endforeach
      </ul>
    </nav>
  </main>
</body>
</html>
