<section class="creator-showcase-journey" aria-label="{{ __($section['title'] ?? '') }}">
  <div class="creator-showcase-heading">
    @if (!empty($section['badge'])) <p class="creator-showcase-eyebrow">{{ __($section['badge']) }}</p> @endif
    @if (!empty($section['title'])) <h2>{{ __($section['title']) }}</h2> @endif
    @if (!empty($section['description'])) <p>{{ __($section['description']) }}</p> @endif
  </div>
  @if (!empty($section['features']))
    <div class="creator-showcase-tab-root" data-home-step-group>
      <div class="creator-showcase-tabs" role="tablist" aria-label="{{ __($section['badge'] ?? $section['title'] ?? '') }}">
        @foreach ($section['features'] as $step => $feature)
          <button type="button" id="home-step-{{ $index }}-{{ $step }}" data-home-step="{{ $step }}" role="tab"
            aria-selected="{{ $loop->first ? 'true' : 'false' }}" tabindex="{{ $loop->first ? 0 : -1 }}"
            aria-controls="home-step-panel-{{ $index }}-{{ $step }}">
            <span class="creator-step-index" aria-hidden="true">{{ str_pad($loop->iteration, 2, '0', STR_PAD_LEFT) }}</span>
            {{ __($feature['title']) }}
          </button>
        @endforeach
      </div>
      @foreach ($section['features'] as $step => $feature)
        <div id="home-step-panel-{{ $index }}-{{ $step }}" data-home-step-panel="{{ $step }}" role="tabpanel"
          aria-labelledby="home-step-{{ $index }}-{{ $step }}" class="creator-showcase-tab-panel" @unless ($loop->first) hidden @endunless>
          @if (!empty($feature['image']['src']))
            <div class="creator-showcase-tab-art">
              <figure class="creator-journey-artwork">
                @include('seo.landing-page.preview-image', ['media' => $feature['image'], 'mediaAlt' => '', 'mediaClasses' => ''])
              </figure>
            </div>
          @endif
          <p>{{ __($feature['description'] ?? '') }}</p>
        </div>
      @endforeach
    </div>
  @endif
</section>
