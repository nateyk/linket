@unless ($featureBodyOnly ?? false)
    <p>{{ $page['description'] }}</p>
@endunless

<h2>{{ $page['benefits_heading'] }}</h2>
@foreach ($page['benefits'] as $title => $description)
    <h3>{{ $title }}</h3>
    <p>{{ $description }}</p>
@endforeach

<h2>{{ $page['example_heading'] }}</h2>
<p>{{ $page['example'] }}</p>
@foreach ($page['extra_sections'] ?? [] as $heading => $text)
    <h2>{{ $heading }}</h2>
    <p>{{ $text }}</p>
@endforeach
@if (isset($page['body_image']))
    <p><img src="{{ $page['body_image']['path'] }}" alt="{{ $page['body_image']['alt'] }}" width="{{ $page['body_image']['width'] }}" height="{{ $page['body_image']['height'] }}" /></p>
@endif

<h2>{{ $page['steps_heading'] }}</h2>
<ol>
    @foreach ($page['steps'] as $step)
        <li>{{ $step }}</li>
    @endforeach
</ol>

<h2>Frequently asked questions</h2>
@foreach ($page['questions'] as $question => $answer)
    <h3>{{ $question }}</h3>
    <p>{{ $answer }}</p>
@endforeach
