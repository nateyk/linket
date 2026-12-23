@if (($measurementId = settings('analytics.tracking_code')) && strcasecmp(request()->getHost(), (string) parse_url(app(\App\Core\Seo\CanonicalUrl::class)->platform(), PHP_URL_HOST)) === 0)
  <meta id="creator-analytics-config" data-keep="true" data-measurement-id="{{ $measurementId }}" data-consent-url="{{ url('/api/v1/creator-conversion/consent') }}" data-authenticated="{{ auth()->check() ? 'true' : 'false' }}">
  <script defer src="{{ asset('js/creator-analytics-state.js') }}"></script>
  <script defer src="{{ asset('js/creator-analytics.js') }}"></script>
  <script defer src="{{ asset('js/creator-analytics-consent.js') }}"></script>
@endif
