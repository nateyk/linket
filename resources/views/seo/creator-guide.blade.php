@extends('seo.public-guide-layout', [
    'pageMeta' => [
        'title' => $page['title'].' | Linket',
        'description' => $page['description'],
        'canonical' => $canonical,
        'image' => settings('branding.social_image')
            ? asset(settings('branding.social_image')) : $urls->platform('images/linket-share.png'),
    ],
])

@section('content')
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
@endsection
