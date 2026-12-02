<section>
  @if (!empty($section['badge']))
    <span>{{ $section['badge'] }}</span>
  @endif
  @if (!empty($section['title']))
    <h2>{{ $section['title'] }}</h2>
  @endif
  @if (!empty($section['description']))
    <p>{{ $section['description'] }}</p>
  @endif
  @foreach ($section['questions'] ?? [] as $question)
    <h3>{{ $question['question'] }}</h3>
    <p>{{ $question['answer'] }}</p>
  @endforeach
</section>
