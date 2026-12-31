<div class="mx-auto max-w-7xl scroll-mt-16 px-5 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24" id="pricing-section">
  <div class="mb-8 text-center sm:mb-10">
    @if (!empty($section['title'])) <p class="text-sm font-semibold text-primary">{{ __('Pricing') }}</p> @endif
    <h2 class="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">{{ __($section['title'] ?? 'Pricing') }}</h2>
    @if (!empty($section['description']))
      <p class="mx-auto mt-4 max-w-2xl text-base leading-7 text-muted-foreground sm:text-lg">{{ __($section['description']) }}</p>
    @endif
  </div>
  <div class="mb-8 flex justify-center">
    <a href="/pricing" class="inline-flex min-h-9 items-center rounded-button border border-border px-4 text-sm font-medium hover:bg-accent">{{ __('View pricing') }}</a>
  </div>
  <div data-pricing-layout="landing" class="mx-auto grid w-full max-w-5xl grid-cols-1 items-stretch gap-4 md:grid-cols-2 lg:gap-6">
    @foreach ($products['data'] ?? [] as $plan)
      @continue(!empty($plan['hidden']))
      @include('seo.landing-page.plan', ['visualPreview' => true])
    @endforeach
  </div>
</div>
