@if (!empty($media['src']))
  <img src="{{ $imageUrl($media['src']) }}" alt="{{ $mediaAlt ?? '' }}" class="{{ $mediaClasses ?? '' }}"
    @if (!empty($media['width'])) width="{{ $media['width'] }}" @endif
    @if (!empty($media['height'])) height="{{ $media['height'] }}" @endif
    loading="lazy" decoding="async">
@endif
