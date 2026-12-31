@php
  $catalog = in_array($section['presentation'] ?? '', ['catalog', 'journey'], true);
  $columns = match ((string) ($section['maxColumns'] ?? '')) {
      '3' => 'lg:grid-cols-3', '4' => 'lg:grid-cols-4', default => 'lg:grid-cols-2',
  };
@endphp
<section class="py-16 sm:py-20 lg:py-24 {{ !empty($section['mutedBg']) ? 'bg-muted/40 dark:bg-card' : '' }}" aria-label="{{ __($section['title'] ?? '') }}">
  <div class="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
    <div class="mx-auto max-w-2xl text-center">
      @if (!empty($section['badge'])) <p class="text-sm font-semibold text-primary">{{ __($section['badge']) }}</p> @endif
      @if (!empty($section['title'])) <h2 class="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">{{ __($section['title']) }}</h2> @endif
      @if (!empty($section['description'])) <p class="mt-4 text-base/7 text-muted-foreground sm:text-lg">{{ __($section['description']) }}</p> @endif
    </div>
    @if ($catalog)
      <ul class="mt-10 grid grid-cols-1 gap-4 sm:mt-12 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
        @foreach ($section['features'] ?? [] as $feature)
          <li class="group flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card">
            <div class="flex aspect-[16/10] items-center justify-center overflow-hidden border-b border-border bg-primary/5">
              @if (!empty($feature['image']['src']))
                @include('seo.landing-page.preview-image', ['media' => $feature['image'], 'mediaAlt' => '', 'mediaClasses' => 'size-full object-contain p-4 sm:p-5'])
              @else
                <div aria-hidden="true" class="size-16 rounded-card-sm bg-primary/10 ring-1 ring-primary/10"></div>
              @endif
            </div>
            <div class="flex-1 p-5 lg:p-6">
              <h3 class="text-base/6 font-semibold text-foreground">{{ __($feature['title']) }}</h3>
              <p class="mt-2 text-sm leading-6 text-muted-foreground">{{ __($feature['description'] ?? '') }}</p>
            </div>
          </li>
        @endforeach
      </ul>
    @else
      @if ($showcase && collect($section['features'] ?? [])->contains('icon', 'insights'))
        @include('seo.landing-page.preview-dashboard')
      @endif
      <dl class="mx-auto mt-10 grid max-w-xl grid-cols-1 gap-8 sm:mt-12 sm:grid-cols-2 lg:max-w-none {{ $columns }}">
        @foreach ($section['features'] ?? [] as $feature)
          <div class="flex min-w-0 items-start gap-x-3 gap-y-3 border-t border-border pt-5 {{ !empty($section['iconsOnTop']) ? 'flex-col items-center' : '' }}">
            @if (!empty($feature['icon']))
              <span aria-hidden="true" class="flex size-10 shrink-0 items-center justify-center rounded-card-xs bg-primary/10 text-primary">
                <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 9v12"/></svg>
              </span>
            @endif
            <div class="min-w-0 flex-auto {{ !empty($section['iconsOnTop']) ? 'text-center' : '' }}">
              <dt class="text-base/6 font-semibold text-foreground">{{ __($feature['title']) }}</dt>
              <dd class="mt-1 text-base/7 text-muted-foreground">{{ __($feature['description'] ?? '') }}</dd>
            </div>
          </div>
        @endforeach
      </dl>
    @endif
  </div>
</section>
