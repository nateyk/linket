@php
  // The landing table starts on yearly and falls back to the first price.
  $prices = collect($plan['prices'] ?? []);
  $annual = $prices->first(fn ($item) =>
      (($item['interval'] ?? '') === 'month' && ($item['interval_count'] ?? 0) >= 12)
      || (($item['interval'] ?? '') === 'year' && ($item['interval_count'] ?? 0) >= 1)
  );
  $price = $annual ?? $prices->first();
  $features = ($plan['pricing_features'] ?? []) ?: ($plan['feature_list'] ?? []);
@endphp
<article>
  <h3>{{ $plan['name'] }}</h3>
  @if (!empty($plan['description']))
    <p>{{ $plan['description'] }}</p>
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
    <p>{{ $formatted }} / {{ $price['interval'] ?? 'month' }}</p>
    @if ($annual)
      <p>Billed annually</p>
    @endif
  @elseif (!empty($plan['free']))
    <p>Free</p>
  @else
    <p>Price unavailable</p>
  @endif
  @if (!empty($plan['free']) || $price)
    <a href="/register?redirectFrom=pricing">
      @if (empty($plan['free']) && ($plan['trial_period_days'] ?? 0) > 0)
        Free {{ $plan['trial_period_days'] }} day trial
      @else
        Get started
      @endif
    </a>
  @endif
  @foreach ($features as $feature)
    @if (stripos($feature, 'commission') === false)
      <p>{{ $feature }}</p>
    @endif
  @endforeach
</article>
