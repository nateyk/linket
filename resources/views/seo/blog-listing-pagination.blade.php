@if ($pagination['last_page'] > 1)
    @php($urls = app(\App\Core\Seo\CanonicalUrl::class))
    <nav aria-label="{{ __('Blog pagination') }}">
        @foreach (range(max(1, $pagination['current_page'] - 2), min($pagination['last_page'], $pagination['current_page'] + 2)) as $page)
            <a href="{{ $urls->blogListing($path, $page, $search ?? null) }}" @if ($page === $pagination['current_page']) aria-current="page" @endif>{{ $page }}</a>
        @endforeach
    </nav>
@endif
