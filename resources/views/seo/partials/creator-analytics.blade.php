@if (($measurementId = settings('analytics.tracking_code')) && strcasecmp(request()->getHost(), (string) parse_url(app(\App\Core\Seo\CanonicalUrl::class)->platform(), PHP_URL_HOST)) === 0)
  <meta id="creator-analytics-config" data-measurement-id="{{ $measurementId }}">
  <script defer src="{{ asset('js/creator-analytics-state.js') }}"></script>
  <script defer src="{{ asset('js/creator-analytics.js') }}"></script>
  <script defer src="{{ asset('js/creator-analytics-consent.js') }}"></script>
@endif
