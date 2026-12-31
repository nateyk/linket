@php
  $features = config('feature-page-links');
  $resources = [
      ['href' => '/#from-your-first-idea-to-your-first-sale', 'label' => 'How It Works'],
      ['href' => '/hc', 'label' => 'Help Center'],
      ['href' => '/blog', 'label' => 'Blog'],
  ];
  $groups = [
      'Features' => collect($features)->flatten(1)->map(fn ($feature) => ['href' => '/features/'.$feature['slug'], 'label' => $feature['label']])->all(),
      'Resources' => $resources,
  ];
  $navClass = 'inline-flex h-9 items-center justify-center gap-1 rounded-button px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-foreground';
  $buttonClass = 'inline-flex h-9 shrink-0 items-center justify-center rounded-button border px-3 text-sm font-medium whitespace-nowrap focus-visible:outline-2 focus-visible:outline-foreground';
  $themeClass = 'inline-flex size-9 shrink-0 items-center justify-center rounded-button text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-foreground';
@endphp
<header data-slot="public-header" class="sticky top-0 z-50 w-full border-b border-border bg-background text-foreground">
  <div class="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
    <div class="flex min-w-0 items-center gap-6">
      <a href="/" class="block shrink-0" aria-label="{{ settings('branding.site_name') }}">
        @foreach (['light' => 'dark', 'dark' => 'light'] as $theme => $logoColor)
          @php
              $wide = settings('branding.logo_'.$logoColor);
              $compact = settings('branding.logo_'.$logoColor.'_mobile');
          @endphp
          <span data-home-logo="{{ $theme }}">
            @if ($wide || $compact)
              <picture>
                <source media="(max-width: 768px)" srcset="{{ $imageUrl($compact ?: $wide) }}">
                <source media="(min-width: 768px)" srcset="{{ $imageUrl($wide ?: $compact) }}">
                <img src="{{ $imageUrl($wide ?: $compact) }}" class="block h-8 w-auto" alt="">
              </picture>
            @else
              <span class="text-xl font-bold">{{ settings('branding.site_name') }}</span>
            @endif
          </span>
        @endforeach
      </a>
      <nav aria-label="{{ __('Main navigation') }}" class="relative hidden max-w-max flex-1 items-center justify-center lg:flex">
        <ul class="flex flex-1 list-none items-center justify-center gap-1">
          @foreach ($groups as $label => $links)
            <li class="group relative">
              <details data-home-menu>
                <summary class="{{ $navClass }} cursor-pointer">
                  {{ __($label) }}
                  <svg aria-hidden="true" class="size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                </summary>
                <div class="absolute top-full left-0 z-50 mt-2 w-60 rounded-card border border-border bg-popover p-2 text-popover-foreground shadow-lg">
                  @foreach ($links as $link)
                    <a class="flex min-h-10 items-center rounded-card-sm px-3 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-foreground" href="{{ $link['href'] }}">{{ __($link['label']) }}</a>
                  @endforeach
                </div>
              </details>
            </li>
          @endforeach
          <li><a class="{{ $navClass }}" href="/pricing">{{ __('Pricing') }}</a></li>
          <li><a class="{{ $navClass }}" href="/contact">{{ __('Contact') }}</a></li>
        </ul>
      </nav>
    </div>
    <div class="hidden items-center gap-2 lg:flex">
      @if (settings('themes.user_change'))
        @include('seo.landing-page.preview-theme-toggle')
      @endif
      @guest
        <a href="/login" class="{{ $buttonClass }} border-transparent text-foreground hover:bg-accent">{{ __('Sign in') }}</a>
        @unless (settings('registration.disable'))
          <a href="/register" class="{{ $buttonClass }} border-primary bg-primary text-primary-foreground">{{ __('Start free') }}</a>
        @endunless
      @else
        <a href="{{ $bootstrapData->get('auth_redirect_uri') ?: '/dashboard' }}" class="{{ $buttonClass }} border-border">{{ __('Dashboard') }}</a>
      @endguest
    </div>
    <div class="flex items-center gap-1 lg:hidden">
      @if (settings('themes.user_change'))
        @include('seo.landing-page.preview-theme-toggle')
      @endif
      <details data-home-menu class="relative">
        <summary aria-label="{{ __('Open navigation menu') }}" class="inline-flex size-11 cursor-pointer items-center justify-center rounded-button hover:bg-accent focus-visible:outline-2 focus-visible:outline-foreground">
          <svg aria-hidden="true" class="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        </summary>
        <div class="fixed top-16 right-0 bottom-0 z-50 w-4/5 max-w-xs overflow-y-auto border-l border-border bg-background p-4 shadow-lg sm:max-w-sm">
          <nav aria-label="{{ __('Mobile navigation') }}" class="grid gap-2">
            @foreach ($groups as $label => $links)
              <details data-home-menu>
                <summary class="flex min-h-12 cursor-pointer items-center justify-between rounded-card-sm border border-border px-3 text-sm font-semibold">
                  {{ __($label) }} <span aria-hidden="true">+</span>
                </summary>
                @foreach ($links as $link)
                  <a class="flex min-h-10 items-center px-4 text-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-foreground" href="{{ $link['href'] }}">{{ __($link['label']) }}</a>
                @endforeach
              </details>
            @endforeach
            <a class="flex min-h-12 items-center rounded-card-sm border border-border px-3 text-sm font-semibold" href="/pricing">{{ __('Pricing') }}</a>
            <a class="flex min-h-12 items-center rounded-card-sm border border-border px-3 text-sm font-semibold" href="/contact">{{ __('Contact') }}</a>
            @guest
              <div class="flex gap-2 border-t border-border pt-3">
                <a href="/login" class="{{ $buttonClass }} min-h-11 flex-1 border-border">{{ __('Sign in') }}</a>
                @unless (settings('registration.disable'))
                  <a href="/register" class="{{ $buttonClass }} min-h-11 flex-1 border-primary bg-primary text-primary-foreground">{{ __('Start free') }}</a>
                @endunless
              </div>
            @else
              <a href="{{ $bootstrapData->get('auth_redirect_uri') ?: '/dashboard' }}" class="{{ $buttonClass }} min-h-11 border-border">{{ __('Dashboard') }}</a>
            @endguest
          </nav>
        </div>
      </details>
    </div>
  </div>
</header>
