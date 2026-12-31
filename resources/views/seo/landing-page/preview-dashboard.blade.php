<figure class="creator-dashboard-preview">
  <figcaption><strong>{{ __('Sales overview') }}</strong><span>{{ __('Sample data') }}</span></figcaption>
  <div class="creator-dashboard-summary">
    <div>{{ __('Total sales') }}<strong>1,250.00 Br</strong>{{ __('5 orders') }}</div>
    <div>
      <svg viewBox="0 0 350 100" role="img" aria-label="0, 1, 0, 2, 1, 0, 1">
        @foreach ([0,1,0,2,1,0,1] as $day => $orders)
          <rect x="{{ $day * 50 + 7 }}" y="{{ 96 - $orders * 44 }}" width="36" height="{{ 4 + $orders * 44 }}" rx="3" fill="currentColor"/>
        @endforeach
      </svg>
      {{ __('Daily orders · Last 7 days') }}
    </div>
  </div>
  <div class="creator-dashboard-order"><span>{{ __('Latest order') }}</span><strong>Arden Brand Kit</strong><span>250.00 Br</span></div>
</figure>
