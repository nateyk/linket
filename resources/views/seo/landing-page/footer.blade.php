@php
  $publicSettings = settings()->getUnflattened();
  unset($publicSettings['landingPage']);
@endphp
<footer>
  <a href="/features/about-linket">{{ __('About Linket') }}</a>
  @foreach (['footer', 'footer-secondary'] as $position)
    @php
      $menus = collect(settings('menus') ?? []);
      $menu = $menus->firstWhere('id', $position)
          ?? $menus->first(fn ($entry) => in_array($position, $entry['positions'] ?? [], true));
    @endphp
    @foreach ($menu['items'] ?? [] as $item)
      @continue(($item['action'] ?? '') === '/features/about-linket')
      @continue(!empty($item['roles']) || !empty($item['permissions']) || !in_array($item['subscriptionStatus'] ?? '', ['', 'unsubscribed'], true))
      @php
        $matches = collect($item['settings'] ?? [])->every(
            fn ($value, $key) => is_scalar($value) && data_get($publicSettings, $key) === $value
        );
        $action = $item['action'] ?? '';
        $publicLink = preg_match('~^(?:/(?!/)|https?://|#)~i', $action)
            && !preg_match('/[\x00-\x20\x5c{}]/', $action);
      @endphp
      @continue(\App\Core\Seo\PublicSocialLink::isGenericHomepage($action))
      @continue(\App\Core\Seo\PublicNavigationLink::isLegacyPortalRoot($action, url('/')))
      @if ($matches && $publicLink && !empty($item['label']))
        <a href="{{ $action }}">{{ $item['label'] }}</a>
      @endif
    @endforeach
  @endforeach
</footer>
