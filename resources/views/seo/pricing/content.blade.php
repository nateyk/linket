<main>
  <h1>Choose the right plan for you</h1>
  <p>Start for free, then upgrade when you're ready to grow.</p>
  @foreach ($publicPricing['data'] ?? [] as $plan)
    @include ('seo.landing-page.plan')
  @endforeach
  @if (!empty($publicPricing['faq']))
    @include ('seo.landing-page.faq', ['section' => $publicPricing['faq']])
  @else
    <h2>Do you have any questions about PRO accounts?</h2>
    <p>Our support team will be happy to assist you.</p>
    <a href="/contact">Contact us</a>
  @endif
</main>
