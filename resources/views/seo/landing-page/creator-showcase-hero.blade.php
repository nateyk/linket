<section class="creator-showcase-hero">
  <div class="creator-showcase-hero-copy">
    @if (!empty($hero['badge']))
      <p class="creator-showcase-badge">{{ __($hero['badge']) }}</p>
    @endif
    @if (!empty($hero['title']))
      <h1>{{ __($hero['title']) }}</h1>
    @endif
    @if (!empty($hero['description']))
      <p class="creator-showcase-lead">{{ __($hero['description']) }}</p>
    @endif
    @if (!empty($hero['buttons']))
      <div class="creator-showcase-actions">
        @foreach ($hero['buttons'] as $button)
          @if (!empty($button['label']) && !empty($button['action']))
            <a href="{{ $button['action'] }}" class="{{ $loop->first ? 'bg-primary text-primary-foreground' : 'border border-border bg-card text-foreground' }} inline-flex items-center justify-center">
              {{ __($button['label']) }}
            </a>
          @endif
        @endforeach
      </div>
    @endif
    <p class="creator-showcase-caption">{{ __('Digital products · Courses · Services') }}</p>
  </div>
  <div class="creator-showcase-hero-frame">
    <figure class="overflow-hidden rounded-card border border-border bg-card text-card-foreground shadow-xl">
      <div class="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3 sm:px-5">
        <div aria-hidden="true" class="hidden items-center gap-1.5 sm:flex">
          @foreach ([35, 25, 15] as $opacity)
            <span class="size-2.5 rounded-full bg-muted-foreground" style="opacity: {{ $opacity / 100 }}"></span>
          @endforeach
        </div>
        <div class="mx-auto flex items-center gap-2 rounded-full border border-border bg-background px-4 py-1 text-xs text-muted-foreground sm:min-w-64">link.et / mela-studio</div>
      </div>
      <div class="grid gap-5 p-4 sm:gap-6 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8 lg:p-8">
        <div class="min-w-0">
          <div aria-hidden="true" class="h-20 overflow-hidden rounded-card-sm bg-primary sm:h-24">
            <svg viewBox="0 0 320 100" preserveAspectRatio="xMidYMid slice" class="size-full fill-current text-primary-foreground">
              <path opacity=".18" d="M-20 80C55 0 98 118 182 35S293-5 352 19v100H-20Z"/>
              <path opacity=".3" d="M-20 109C78 58 132 131 215 69S309 43 352 59v52H-20Z"/>
            </svg>
          </div>
          <div class="relative px-1">
            <div aria-hidden="true" class="-mt-6 flex size-14 items-center justify-center rounded-card-sm border-4 border-card bg-secondary text-xl font-extrabold text-secondary-foreground sm:size-16">M</div>
            <p class="mt-3 text-lg font-bold tracking-tight">Mela Studio</p>
            <p class="mt-0.5 text-xs font-medium text-primary">{{ __('Creative studio') }}</p>
            <p class="mt-3 text-sm/6 text-muted-foreground">{{ __('Design resources and practical lessons for growing brands.') }}</p>
            <div class="mt-4 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
              <span class="rounded-full bg-muted px-2.5 py-1">{{ __('Design') }}</span>
              <span class="rounded-full bg-muted px-2.5 py-1">{{ __('Courses') }}</span>
            </div>
            <p class="mt-4 rounded-card-sm border border-border px-3 py-2 text-xs font-medium">{{ __('Contact studio') }}</p>
          </div>
        </div>
        <div class="min-w-0">
          <div class="flex gap-5 border-b border-border text-xs font-medium text-muted-foreground">
            <span class="border-b-2 border-primary pb-2.5 text-foreground">{{ __('Products') }}</span>
            <span class="pb-2.5">{{ __('Services') }}</span><span class="pb-2.5">{{ __('About') }}</span>
          </div>
          <div class="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
            <div class="col-span-2 overflow-hidden rounded-card-sm border border-border bg-background">
              <img src="{{ asset('linket-hero-artwork.svg') }}" alt="" width="640" height="280" class="aspect-[16/7] w-full object-cover">
              <div class="p-3"><p class="text-sm font-semibold">Brand Design Handbook</p><p class="text-xs text-muted-foreground">{{ __('Ebook') }}</p></div>
            </div>
            @foreach (['Visual Identity Course' => 'Course', 'Social Template Kit' => 'Digital download'] as $title => $kind)
              <div class="overflow-hidden rounded-card-sm border border-border bg-background">
                <div aria-hidden="true" class="aspect-[16/10] bg-secondary"></div>
                <div class="p-3"><p class="text-sm font-semibold">{{ $title }}</p><p class="text-xs text-muted-foreground">{{ __($kind) }}</p></div>
              </div>
            @endforeach
          </div>
        </div>
      </div>
      <figcaption class="border-t border-border bg-muted/40 px-4 py-2 text-center text-xs text-muted-foreground">{{ __('Illustrative Linket storefront') }}</figcaption>
    </figure>
  </div>
</section>
@if (!empty($hero['buttons'][0]['action']) && !empty($hero['buttons'][0]['label']))
  <section class="creator-showcase-statement">
    <div>
      <p class="creator-showcase-eyebrow">{{ __('Linket for creators') }}</p>
      <h2>{{ __('Give your products, courses, and services a home you can share.') }}</h2>
    </div>
    <div class="creator-showcase-actions">
      <a class="inline-flex items-center justify-center bg-primary text-primary-foreground" href="{{ $hero['buttons'][0]['action'] }}">{{ __($hero['buttons'][0]['label']) }}</a>
    </div>
  </section>
@endif
