@extends('seo.public-guide-layout')

@section('content')
    <h1>About Linket</h1>
    <p>Linket helps creators in Ethiopia build a storefront and share it from one link. Creators can publish ebooks, digital downloads, courses and services alongside their profile and links.</p>

    <h2>What creators can publish</h2>
    <p>Share a guide or template as a downloadable file, organize lessons into a course, or list a service so customers can ask about working with you.</p>

    <h2>Plans, checkout and payouts</h2>
    <p>Linket offers Free and Pro plans. Check the <a href="{{ $urls->platform('pricing') }}">pricing page</a> for current plans, features and limits. Eligible paid digital products use Chapa checkout. Linket grants digital access after payment confirmation. Eligible creator withdrawals go through review and settlement.</p>

    <h2>Contact and support</h2>
    <p>Use the <a href="{{ $urls->platform('contact') }}">Contact page</a> for questions about Linket or your storefront.</p>

    <nav aria-label="Learn about Linket">
        <ul>
            @foreach ($guides as $slug => $guide)
                <li><a href="{{ $urls->platform('features/'.$slug) }}">{{ $guide['title'] }}</a></li>
            @endforeach
        </ul>
    </nav>
@endsection
