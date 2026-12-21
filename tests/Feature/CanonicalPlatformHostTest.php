<?php

use App\Http\Middleware\CanonicalPlatformHost;
use Common\Core\AppUrl;
use Illuminate\Http\Request;

test('the production alias redirects public requests to the same canonical path and query', function () {
    app(AppUrl::class)->originalAppUrl = 'https://link.et';
    config(['app.url' => 'https://link.et']);

    foreach (['GET', 'HEAD'] as $method) {
        $response = $this->call($method, 'https://www.link.et/features/about-linket?utm_source=qa%2Ftest&lang=am');
        $response->assertStatus(301)
            ->assertHeader('Location', 'https://link.et/features/about-linket?utm_source=qa%2Ftest&lang=am');
    }
});

test('the redirect excludes custom domains, staging and non-read requests', function () {
    $middleware = app(CanonicalPlatformHost::class);
    $next = static fn () => response('unchanged');

    foreach ([
        ['https://link.et', 'https://link.et/blog', 'GET'],
        ['https://link.et', 'https://creator.example.test/blog', 'GET'],
        ['https://link.et', 'https://www.link.et/blog', 'POST'],
        ['https://linket.agrigebeya.com', 'https://www.link.et/blog', 'GET'],
        ['https://linket.agrigebeya.com', 'https://linket.agrigebeya.com/blog', 'GET'],
    ] as [$origin, $url, $method]) {
        app(AppUrl::class)->originalAppUrl = $origin;
        $response = $middleware->handle(Request::create($url, $method), $next);
        expect($response->getStatusCode())->toBe(200)
            ->and($response->headers->has('Location'))->toBeFalse();
    }
});
