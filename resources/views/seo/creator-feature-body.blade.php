@unless ($featureBodyOnly ?? false)
    <p>{{ $page['description'] }}</p>
@endunless

<h2>What you can do</h2>
@foreach ($page['benefits'] as $title => $description)
    <h3>{{ $title }}</h3>
    <p>{{ $description }}</p>
@endforeach

<h2>How to get started</h2>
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
