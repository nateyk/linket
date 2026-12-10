@extends('seo.public-guide-layout', [
    'pageMeta' => [
        'title' => $page['title'].' | Linket',
        'description' => $page['description'],
        'canonical' => $canonical,
        'image' => settings('branding.social_image')
            ? ($urls->imageUrl(asset(settings('branding.social_image'))) ?? asset(settings('branding.social_image')))
            : $urls->platform('images/linket-share.png'),
    ],
])

@section('content')
    @if ($alternateLanguages)
        <p>
          @if ($guideLanguage === 'am')
              <a lang="en" hreflang="en" href="{{ $alternateLanguages['en'] }}">Read in English</a>
          @else
              <a lang="am" hreflang="am" href="{{ $alternateLanguages['am'] }}">በአማርኛ ያንብቡ</a>
          @endif
        </p>
    @endif
    <h1>{{ $page['title'] }}</h1>
    <p>{{ $page['description'] }}</p>
    <h2>{{ $page['first'] }}</h2>
    <p>{{ $page['detail'] }}</p>
    <h2>{{ $page['second'] }}</h2>
    <p>{{ $page['guidance'] }}</p>
    <a class="start" href="{{ $urls->platform('register') }}">{{ $guideLanguage === 'am' ? 'ሱቅ ይፍጠሩ' : 'Create a storefront' }}</a>
    <nav aria-label="{{ $guideLanguage === 'am' ? 'ተዛማጅ መመሪያዎች' : 'Related guides' }}">
      <h2>{{ $guideLanguage === 'am' ? 'ሌሎች የፈጣሪዎች መመሪያዎች' : 'More creator guides' }}</h2>
      <ul>
        @foreach ($related as $slug => $entry)
          <li><a href="{{ $urls->platform($guidePath.$slug) }}">{{ $entry['title'] }}</a></li>
        @endforeach
      </ul>
    </nav>
@endsection
