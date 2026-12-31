@php
  $variant = $section['mediaVariant'] ?? '';
  $product = $variant === 'showcase' ? ($section['productImage'] ?? []) : [];
  $sales = $variant === 'showcase' ? ($section['salesImage'] ?? []) : [];
  $mobile = $variant === 'browser' ? ($section['mobileImage'] ?? []) : [];
  $hasCards = !empty($product['src']) || !empty($sales['src']);
@endphp
<div data-slot="creator-storefront-artwork" data-artwork-layout="{{ $hasCards || !empty($mobile['src']) ? 'cards' : 'single' }}" class="relative isolate mx-auto w-full max-w-4xl">
  <div aria-hidden="true" data-artwork-glow class="pointer-events-none absolute inset-[12%_8%] -z-10 rounded-full bg-primary/15 blur-3xl dark:bg-primary/20"></div>
  <div class="relative {{ $hasCards ? 'mx-auto w-[46%]' : '' }}">
    @include('seo.landing-page.preview-image', ['media' => $section['image'], 'mediaAlt' => $section['imageAlt'] ?? '', 'mediaClasses' => 'block h-auto w-full object-contain'])
  </div>
  @if (!empty($product['src']))
    @include('seo.landing-page.preview-image', ['media' => $product, 'mediaAlt' => __('Example storefront product'), 'mediaClasses' => 'absolute top-[36%] left-0 h-auto w-[34%] object-contain'])
  @endif
  @if (!empty($sales['src']))
    @include('seo.landing-page.preview-image', ['media' => $sales, 'mediaAlt' => __('Illustrative sales dashboard, sample data'), 'mediaClasses' => 'absolute top-[48%] right-0 h-auto w-[34%] object-contain'])
    <p class="mt-3 text-center text-xs text-muted-foreground">{{ __('Example storefront and illustrative sales data') }}</p>
  @endif
  @if (!empty($mobile['src']))
    @include('seo.landing-page.preview-image', ['media' => $mobile, 'mediaAlt' => $section['mobileImageAlt'] ?? '', 'mediaClasses' => 'absolute right-0 bottom-0 h-auto w-[30%] object-contain'])
  @endif
</div>
