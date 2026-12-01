@if(isset($meta))
    @foreach($meta->getAll() as $tag)
        @if ($tag['nodeName'] === 'meta')
            <meta {!!$meta->tagToString($tag)!!} class="dst">
        @elseif ($tag['nodeName'] === 'link')
            <link {!!$meta->tagToString($tag)!!} class="dst">
        @elseif ($tag['nodeName'] === 'title')
            <title class="dst">{{$tag['_text']}}</title>
        @elseif ($tag['nodeName'] === 'script')
            @php($jsonLd = \Common\Core\Prerender\SafeJsonLd::encode($tag['_text'] ?? null))
            @if ($jsonLd !== null)
                <script class="dst" type="application/ld+json">{!! $jsonLd !!}</script>
            @endif
        @endif
    @endforeach
@endif
