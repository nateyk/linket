<footer>
  @foreach (['footer', 'footer-secondary'] as $position)
    @php
      $menus = collect(settings('menus') ?? []);
      $menu = $menus->firstWhere('id', $position)
          ?? $menus->first(fn ($entry) => in_array($position, $entry['positions'] ?? [], true));
    @endphp
    @foreach ($menu['items'] ?? [] as $item)
      @continue(!empty($item['roles']) || !empty($item['permissions']) || !empty($item['settings']) || !empty($item['subscriptionStatus']))
      @php
        $action = $item['action'] ?? '';
        $publicLink = preg_match('~^(?:/(?!/)|https?://|#)~i', $action)
            && !preg_match('/[\x00-\x20\x5c{}]/', $action);
      @endphp
      @if ($publicLink && !empty($item['label']))
        <a href="{{ $action }}">{{ $item['label'] }}</a>
      @endif
    @endforeach
  @endforeach
</footer>
