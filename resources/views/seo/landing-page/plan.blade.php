@php
  // Canonical Pro defaults to its current monthly checkout price.
  $visualPreview = $visualPreview ?? false;
  $prices = collect($plan['prices'] ?? []);
  $annual = $prices->first(fn ($item) =>
      (($item['interval'] ?? '') === 'month' && ($item['interval_count'] ?? 0) >= 12)
      || (($item['interval'] ?? '') === 'year' && ($item['interval_count'] ?? 0) >= 1)
  );
  $price = ($plan['system_key'] ?? null) === 'pro'
      ? $prices->first(fn ($item) => (int) ($item['id'] ?? 0) === (int) ($plan['chapa_monthly_price_id'] ?? 0) && !empty($item['id']))
      : ($annual ?? $prices->first());
  if (($plan['system_key'] ?? null) === 'pro') {
      $annual = $prices->first(fn ($item) => !empty($item['id'])
          && (int) $item['id'] === (int) ($plan['chapa_annual_price_id'] ?? 0)
          && strtoupper($item['currency'] ?? '') === 'ETB'
          && ($item['amount'] ?? 0) > 0
          && ((($item['interval'] ?? '') === 'year' && (int) ($item['interval_count'] ?? 0) === 1)
              || (($item['interval'] ?? '') === 'month' && (int) ($item['interval_count'] ?? 0) === 12)));
  }
  // The first visual paint matches the interactive table's monthly default.
  // Keep the crawler's legacy annual-summary rendering unchanged.
  if ($visualPreview && ($plan['system_key'] ?? null) !== 'pro') {
      $price = $prices->first(fn ($item) => ($item['interval'] ?? '') === 'month' && (int) ($item['interval_count'] ?? 0) === 1)
          ?? $prices->first(fn ($item) => (($item['interval'] ?? '') === 'day' && (int) ($item['interval_count'] ?? 0) >= 30)
              || (($item['interval'] ?? '') === 'month' && (int) ($item['interval_count'] ?? 0) >= 1))
          ?? $prices->first();
  }
  $features = ($plan['pricing_features'] ?? []) ?: ($plan['feature_list'] ?? []);
@endphp
@if ($visualPreview)
  <article class="home-preview-plan" data-landing-tier="{{ !empty($plan['free']) ? 'free' : (($plan['system_key'] ?? null) === 'pro' || !empty($plan['recommended']) ? 'pro' : 'other') }}">
@else
  <article>
@endif
  <h3>{{ $plan['name'] }}</h3>
  @if (!empty($plan['description']))
    <p>{{ $plan['description'] }}</p>
  @elseif ($visualPreview)
    <p>{{ __(!empty($plan['free']) ? 'Start selling online for free.' : 'More room to grow your business.') }}</p>
  @endif
  @if (isset($price['amount']))
    @php
      $amount = $price['amount'] / max(1, $price['interval_count'] ?? 1);
      $currency = strtoupper($price['currency'] ?? settings('billing.currency') ?? 'ETB');
      $number = number_format($amount, 2);
      if ($currency === 'ETB') {
          $symbol = settings('billing.currency_symbol') ?? 'Br';
          $formatted = settings('billing.currency_symbol_position') === 'before'
              ? "$symbol $number" : "$number $symbol";
      } else {
          $formatted = (new \NumberFormatter('en_US', \NumberFormatter::CURRENCY))
              ->formatCurrency($amount, $currency) ?: "$number $currency";
      }
    @endphp
    @if ($visualPreview)
      <p class="home-preview-plan-price">{{ $formatted }} / {{ $price['interval'] ?? 'month' }}</p>
    @else
      <p>{{ $formatted }} / {{ $price['interval'] ?? 'month' }}</p>
    @endif
    @if (!$visualPreview && $annual && ($plan['system_key'] ?? null) === 'pro')
      <p>{{ number_format($annual['amount'], 2) }} {{ $annual['currency'] }} / year</p>
    @elseif (!$visualPreview && $annual)
      <p>Billed annually</p>
    @endif
  @elseif (!empty($plan['free']))
    @if ($visualPreview)
      <p class="home-preview-plan-price">{{ settings('billing.currency_symbol_position') === 'before' ? (settings('billing.currency_symbol') ?? 'Br').' 0.00' : '0.00 '.(settings('billing.currency_symbol') ?? 'Br') }} / {{ __('month') }}</p>
    @else
      <p>Free</p>
    @endif
  @else
    <p>Price unavailable</p>
  @endif
  @if (!empty($plan['free']) || $price)
    <a href="{{ $visualPreview && empty($plan['free']) ? '/pricing' : '/register?redirectFrom=pricing' }}">
      @if ($visualPreview && empty($plan['free']))
        {{ __('View pricing') }}
      @elseif (empty($plan['free']) && ($plan['trial_period_days'] ?? 0) > 0)
        Free {{ $plan['trial_period_days'] }} day trial
      @else
        {{ ($plan['system_key'] ?? null) === 'pro' ? 'Get Pro' : 'Get started' }}
      @endif
    </a>
  @endif
  @foreach ($features as $feature)
    @if (stripos($feature, 'commission') === false && stripos($feature, 'workspace') === false)
      <p>{{ $feature }}</p>
    @endif
  @endforeach
</article>
