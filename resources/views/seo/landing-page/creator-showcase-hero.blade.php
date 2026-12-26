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
    @if (!empty($hero['showcaseImage']['src']))
      <figure class="overflow-hidden rounded-card border border-border bg-card text-card-foreground shadow-xl">
        <div class="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3 sm:px-5">
          <div aria-hidden="true" class="hidden items-center gap-1.5 sm:flex">
            @foreach ([35, 25, 15] as $opacity)
              <span class="size-2.5 rounded-full bg-muted-foreground" style="opacity: {{ $opacity / 100 }}"></span>
            @endforeach
          </div>
          <div class="mx-auto rounded-full border border-border bg-background px-4 py-1 text-xs text-muted-foreground sm:min-w-64">{{ __('Linket storefront preview') }}</div>
        </div>
        <img
          src="{{ asset($hero['showcaseImage']['src']) }}"
          alt="{{ trim($hero['imageAlt'] ?? '') ?: __('Linket storefront preview') }}"
          @if (!empty($hero['showcaseImage']['width'])) width="{{ $hero['showcaseImage']['width'] }}" @endif
          @if (!empty($hero['showcaseImage']['height'])) height="{{ $hero['showcaseImage']['height'] }}" @endif
          fetchpriority="high" decoding="async" class="block h-auto w-full"
        >
      </figure>
    @else
    <figure class="overflow-hidden rounded-card border border-border bg-card text-card-foreground shadow-xl">
      <div class="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3 sm:px-5">
        <div aria-hidden="true" class="hidden items-center gap-1.5 sm:flex">
          @foreach ([35, 25, 15] as $opacity)
            <span class="size-2.5 rounded-full bg-muted-foreground" style="opacity: {{ $opacity / 100 }}"></span>
          @endforeach
        </div>
        <a href="https://linket.agrigebeya.com/noavcth7" class="mx-auto flex items-center gap-2 rounded-full border border-border bg-background px-4 py-1 text-xs text-muted-foreground sm:min-w-64">linket.agrigebeya.com / noavcth7</a>
      </div>
      <div class="grid gap-5 p-4 sm:gap-6 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8 lg:p-8">
        <div class="min-w-0">
          <img src="{{ asset('linket-showcase-cover.jpg') }}" alt="" width="1400" height="470" class="h-20 w-full rounded-card-sm object-cover sm:h-24">
          <div class="relative px-1">
            <img src="{{ asset('linket-showcase-portrait.jpg') }}" alt="" width="600" height="600" class="-mt-6 size-16 rounded-card-sm border-4 border-card object-cover">
            <p class="mt-3 text-lg font-bold tracking-tight">Mela Studio</p>
            <p class="mt-0.5 text-xs font-medium text-primary">{{ __('UI/UX designer') }}</p>
            <p class="mt-3 text-sm/6 text-muted-foreground">{{ __('Design resources and practical lessons for growing brands.') }}</p>
            <div class="mt-4 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
              @foreach (['Branding', 'Figma', 'Design systems'] as $skill)
                <span class="rounded-full bg-muted px-2.5 py-1">{{ __($skill) }}</span>
              @endforeach
            </div>
            <a href="https://linket.agrigebeya.com/noavcth7" class="mt-4 flex items-center justify-center rounded-card-sm border border-border px-3 py-2 text-xs font-medium">{{ __('View storefront') }}</a>
          </div>
        </div>
        <div class="min-w-0">
          <div class="border-b border-border text-xs font-medium">
            <span class="inline-block border-b-2 border-primary pb-2.5">{{ __('Products') }}</span>
          </div>
          <div class="mt-4 grid grid-cols-2 gap-3 sm:gap-4">
            @foreach ([
              [36, 'Brand Design Handbook', 'linket-showcase-handbook.jpg', 'Ebook'],
              [37, 'Social Template Kit', 'linket-showcase-social.jpg', 'Digital download'],
              [38, 'Visual Identity Course', 'linket-showcase-course.jpg', 'Course'],
            ] as [$id, $title, $image, $kind])
              <a href="https://linket.agrigebeya.com/noavcth7/products/{{ $id }}" class="{{ $loop->first ? 'col-span-2' : '' }} min-w-0 overflow-hidden rounded-card-sm border border-border bg-background">
                <img src="{{ asset($image) }}" alt="" width="1200" height="675" class="{{ $loop->first ? 'aspect-[16/7]' : 'aspect-video' }} w-full object-cover">
                <div class="flex flex-col gap-1 p-3 sm:p-4">
                  <span class="text-sm font-semibold">{{ $title }}</span>
                  <span class="text-xs text-muted-foreground">{{ __($kind) }}</span>
                </div>
              </a>
            @endforeach
          </div>
        </div>
      </div>
      <figcaption class="border-t border-border bg-muted/40 px-4 py-2 text-center text-xs text-muted-foreground">{{ __('Mela Studio on Linket') }}</figcaption>
    </figure>
    @endif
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
