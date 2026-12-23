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
    <nav aria-label="Creator setup guides">
      <h2>Explore creator setup guides</h2>
      <a href="/features/storefront-builder">Set up a storefront</a>
      <a href="/features/downloads">Sell a digital download</a>
      <a href="/features/courses">Create an online course</a>
    </nav>
</main>
