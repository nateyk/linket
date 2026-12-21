<main data-help-discovery>
    <h1>{{ __('How can we help you?') }}</h1>
    @foreach ($categories as $category)
        <section>
            <h2><a href="/hc/categories/{{ $category->id }}/{{ slugify($category->name) ?: 'category' }}">{{ $category->name }}</a></h2>
            @if ($category->articles->isNotEmpty())
                <ul>
                    @foreach ($category->articles as $article)
                        <li><a href="/hc/articles/{{ $article->id }}/{{ slugify($article->title) ?: 'article' }}">{{ $article->title }}</a></li>
                    @endforeach
                </ul>
            @endif
            @foreach ($category->sections as $section)
                <h3><a href="/hc/categories/{{ $section->id }}/{{ slugify($section->name) ?: 'category' }}">{{ $section->name }}</a></h3>
                @if ($section->articles->isNotEmpty())
                    <ul>
                        @foreach ($section->articles as $article)
                            <li><a href="/hc/articles/{{ $article->id }}/{{ slugify($article->title) ?: 'article' }}">{{ $article->title }}</a></li>
                        @endforeach
                    </ul>
                @endif
            @endforeach
        </section>
    @endforeach
</main>
