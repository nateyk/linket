@extends('seo.public-guide-layout')

@section('content')
    <h1>About Linket</h1>
    <p>Linket is a digital business platform for creators, educators, independent professionals, and small businesses in Ethiopia. Build a storefront where customers can buy your digital products and courses or get in touch about your services.</p>

    <h2>Bring the work you already do online</h2>
    <p>A teacher can sell an original revision guide or <a href="{{ $urls->platform('features/courses') }}">create an online course</a>. A designer can offer <a href="{{ $urls->platform('features/downloads') }}">digital downloads</a>. A photographer can show their work and receive <a href="{{ $urls->platform('features/services') }}">service inquiries</a>. Start with one offer and give customers a place to find it.</p>

    <h2>How Linket works</h2>
    <p>Customize your <a href="{{ $urls->platform('features/storefront-builder') }}">Linket storefront</a>, add your first offer, and share the store address on social media, in Telegram, or directly with customers. Learn how to arrange a <a href="{{ $urls->platform('features/link-in-bio') }}">link-in-bio storefront</a> for visitors on phones. Use your dashboard to manage products, follow orders, and see how people engage with your page.</p>

    <h2>Plans, checkout and payouts</h2>
    <p>Start with the Free plan and no upfront subscription fee. Compare <a href="{{ $urls->platform('pricing') }}">Free and Pro</a> for current features, limits, and fees. Customers use Chapa checkout for eligible paid digital products and gain access after payment confirmation. Eligible withdrawal requests go through review and settlement.</p>

    <h2>Contact and support</h2>
    <p>Use the <a href="{{ $urls->platform('contact') }}">Contact page</a> for questions about Linket or your storefront.</p>
    @unless (settings('registration.disable'))
      <a class="start" data-creator-cta="about" href="{{ $urls->platform('register') }}">Create your storefront</a>
    @endunless

    <nav aria-label="Learn about Linket">
        <ul>
            @foreach ($guides as $slug => $guide)
                <li><a href="{{ $urls->platform('features/'.$slug) }}">{{ $guide['title'] }}</a></li>
            @endforeach
        </ul>
    </nav>
@endsection
