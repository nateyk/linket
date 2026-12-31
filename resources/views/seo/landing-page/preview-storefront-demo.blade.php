    <figure class="overflow-hidden rounded-card border border-border bg-card text-card-foreground shadow-xl">
      <div class="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3 sm:px-5">
        <div aria-hidden="true" class="hidden items-center gap-1.5 sm:flex">
          @foreach ([35, 25, 15] as $opacity)
            <span class="size-2.5 rounded-full bg-muted-foreground" style="opacity: {{ $opacity / 100 }}"></span>
          @endforeach
        </div>
        <a href="https://linket.agrigebeya.com/noavcth7" class="mx-auto flex min-w-0 items-center gap-2 rounded-full border border-border bg-background px-4 py-1 text-xs text-muted-foreground sm:min-w-64"><svg class="size-3.5 shrink-0" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1.7 1.7m2.7 6.3a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1.7-1.7"/></svg><span>link.et / selamstudio</span></a>
      </div>
      <div class="grid gap-5 p-4 sm:gap-6 sm:p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-8 lg:p-8">
        <div class="min-w-0">
          <img src="{{ asset('linket-showcase-cover.jpg') }}" alt="" width="1400" height="470" @if (($previewVariant ?? 'hero') === 'grid' || ($lazyDemo ?? false)) loading="lazy" @endif decoding="async" class="h-20 w-full rounded-card-sm object-cover sm:h-24">
          <div class="relative px-1">
            <img src="{{ asset('linket-showcase-portrait.jpg') }}" alt="" width="600" height="600" @if (($previewVariant ?? 'hero') === 'grid' || ($lazyDemo ?? false)) loading="lazy" @endif decoding="async" class="-mt-6 size-16 rounded-card-sm border-4 border-card object-cover">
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
          <div class="{{ ($previewVariant ?? 'hero') === 'grid' ? 'mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4' : 'mt-4 grid grid-cols-2 gap-3 sm:gap-4' }}">
            @foreach ([
              [36, 'Brand Design Handbook', 'linket-showcase-handbook.jpg', 'Ebook'],
              [37, 'Social Template Kit', 'linket-showcase-social.jpg', 'Digital download'],
              [38, 'Visual Identity Course', 'linket-showcase-course.jpg', 'Course'],
            ] as [$id, $title, $image, $kind])
              <a href="https://linket.agrigebeya.com/noavcth7/products/{{ $id }}" class="{{ (($previewVariant ?? 'hero') === 'hero' && $loop->first) ? 'col-span-2' : '' }} min-w-0 overflow-hidden rounded-card-sm border border-border bg-background">
                <img src="{{ asset($image) }}" alt="" width="1200" height="675" @if (($previewVariant ?? 'hero') === 'grid' || ($lazyDemo ?? false)) loading="lazy" @endif decoding="async" class="{{ (($previewVariant ?? 'hero') === 'hero' && $loop->first) ? 'aspect-[16/7]' : 'aspect-video' }} w-full object-cover">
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
