<div class="mx-auto max-w-7xl px-5 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24 creator-showcase-faq">
  <div class="mx-auto flex max-w-7xl flex-col gap-8">
    <div class="text-center">
      @if (!empty($section['badge'])) <p class="text-sm font-semibold text-primary">{{ __($section['badge']) }}</p> @endif
      @if (!empty($section['title'])) <h2 class="text-3xl font-semibold tracking-tight text-pretty sm:text-4xl lg:text-5xl">{{ __($section['title']) }}</h2> @endif
      @if (!empty($section['description'])) <p class="mt-4 text-lg text-muted-foreground">{{ __($section['description']) }}</p> @endif
    </div>
    <div class="home-preview-faq w-full border-t border-border">
      @foreach ($section['questions'] ?? [] as $question)
        <details>
          <summary>{{ __($question['question']) }}</summary>
          <p class="text-muted-foreground">{{ __($question['answer']) }}</p>
        </details>
      @endforeach
    </div>
  </div>
</div>
