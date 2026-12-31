<div @if ($showcase) data-showcase-section="footer" @endif class="{{ $showcase ? 'dark' : '' }} bg-background text-foreground">
  <div class="mx-auto max-w-7xl px-5 pt-8 pb-7 sm:px-6 lg:px-8 md:pb-12">
    <div class="[&_footer]:flex [&_footer]:flex-wrap [&_footer]:gap-4 [&_a]:text-sm [&_a]:font-medium [&_a]:hover:underline">
      @include('seo.landing-page.footer')
    </div>
    <p class="mt-6 border-t border-border pt-4 text-sm text-muted-foreground">{{ __('Copyright') }} © {{ date('Y') }} {{ settings('branding.site_name') }}</p>
  </div>
</div>
