<meta property="og:site_name" content="{{ settings('branding.site_name') }}" />
<meta property="og:type" content="{{ $type ?? 'website' }}" />
<title>{{ $title }}</title>
<meta property="og:title" content="{{ $title }}" />
<meta name="twitter:title" content="{{ $title }}" />
<link rel="canonical" href="{{ $canonical }}" />
<meta property="og:url" content="{{ $canonical }}" />
@if (!empty($description))
    <meta name="description" content="{{ $description }}" />
    <meta property="og:description" content="{{ $description }}" />
    <meta name="twitter:description" content="{{ $description }}" />
@endif
@if (!empty($image))
    <meta property="og:image" content="{{ $image }}" />
    <meta name="twitter:image" content="{{ $image }}" />
    <meta name="twitter:card" content="summary_large_image" />
@else
    <meta name="twitter:card" content="summary" />
@endif
