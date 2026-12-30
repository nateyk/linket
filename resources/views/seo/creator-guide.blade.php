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
    @foreach ($page['sections'] ?? [] as $heading => $text)
      <h2>{{ $heading }}</h2>
      <p>{{ $text }}</p>
    @endforeach
    @if (!empty($page['questions']))
      <h2>{{ $guideLanguage === 'am' ? 'በተደጋጋሚ የሚጠየቁ ጥያቄዎች' : 'Frequently asked questions' }}</h2>
      @foreach ($page['questions'] as $question => $answer)
        <h3>{{ $question }}</h3>
        <p>{{ $answer }}</p>
      @endforeach
    @endif
    @if ($guideLanguage === 'en')
      <p>Explore the <a href="{{ $urls->platform('features/storefront-builder') }}">storefront builder</a>, <a href="{{ $urls->platform('features/downloads') }}">digital downloads</a> or <a href="{{ $urls->platform('features/courses') }}">online courses</a>.</p>
    @endif
    @unless (settings('registration.disable'))
      <a class="start" data-creator-cta="feature" href="{{ $urls->platform($guideLanguage === 'am' ? 'register?lang=am' : 'register') }}">{{ $guideLanguage === 'am' ? 'ሱቅ ይፍጠሩ' : 'Create a storefront' }}</a>
    @endunless
    <nav aria-label="{{ $guideLanguage === 'am' ? 'ተዛማጅ መመሪያዎች' : 'Related guides' }}">
      <h2>{{ $guideLanguage === 'am' ? 'ሌሎች የፈጣሪዎች መመሪያዎች' : 'More creator guides' }}</h2>
      <ul>
        @foreach ($related as $slug => $entry)
          <li><a href="{{ $urls->platform($guidePath.$slug) }}">{{ $entry['title'] }}</a></li>
        @endforeach
      </ul>
    </nav>
@endsection
