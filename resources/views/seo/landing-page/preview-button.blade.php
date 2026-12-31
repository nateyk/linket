@php
  $action = $button['action'] ?? '';
  $safeAction = is_string($action) && preg_match('~^(?:/(?!/)|https?://|#|[a-z0-9][a-z0-9/_-]*$)~i', $action)
      && !preg_match('/[\x00-\x20\x5c{}]/', $action);
  $variant = $button['variant'] ?? 'default';
  $primary = ($button['color'] ?? ($variant === 'default' ? 'primary' : 'default')) === 'primary';
  $classes = match ($variant) {
      'outline' => $primary ? 'border-primary/50 text-primary' : 'border-border text-foreground',
      'ghost', 'link' => $primary ? 'border-transparent text-primary' : 'border-transparent text-foreground',
      default => $primary ? 'border-primary bg-primary text-primary-foreground' : 'border-secondary bg-secondary text-foreground',
  };
@endphp
@if ($safeAction && !empty($button['label']))
  <a href="{{ $action }}" class="{{ $classes }} inline-flex min-h-10 shrink-0 items-center justify-center rounded-button border px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-foreground">{{ __($button['label']) }}</a>
@endif
