<?php

use App\CreatorServices\Controllers\PublicServicePageController;
use App\Core\Seo\CreatorFeatureController;
use App\Core\Seo\SitemapDiscoveryController;
use App\CreatorServices\PublicCreatorServices;
use App\Demo\Controllers\DemoLoginController;
use App\HelpCenter\Controllers\LegacyHelpRedirectController;
use App\HelpCenter\Controllers\SearchTermController;
use App\Links\Controllers\FallbackRouteController;
use App\Links\Controllers\LinkImageController;
use App\Payments\Controllers\ChapaBillingHistoryController;
use App\QrCodes\Controllers\QrCodesController;
use App\Registry\Controllers\RegistryController;
use App\Storefront\Controllers\AdminDigitalProductsController;
use App\Storefront\Controllers\CustomerOrderPortalController;
use App\Storefront\Controllers\PublicDigitalProductPageController;
use Common\Blog\Http\Controllers\BlogController;
use Common\Core\Controllers\HomeController;
use Common\Pages\CustomPageController;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

if (config('app.demo')) {
  Route::post('demo-login', DemoLoginController::class)->withoutMiddleware(PreventRequestForgery::class);
}

Route::get('features/about-linket', \App\Core\Seo\AboutLinketController::class);

Route::get('features/{feature}', CreatorFeatureController::class)
    ->whereIn('feature', array_keys(config('feature-pages')))
    ->name('feature-page');

Route::get('features/{guide}', \App\Core\Seo\CreatorGuideController::class)
    ->whereIn('guide', array_keys(config('creator-guides')));

Route::get('am/features/{guide}', \App\Core\Seo\CreatorGuideController::class)
    ->whereIn('guide', array_keys(config('creator-guides-am')))
    ->defaults('locale', 'am');
Route::get('robots.txt', [SitemapDiscoveryController::class, 'robots']);
Route::get('sitemap.xml', [SitemapDiscoveryController::class, 'index']);
Route::get('storage/sitemaps/{name}.xml', [SitemapDiscoveryController::class, 'legacy'])
    ->where('name', '[a-z0-9-]+');
Route::get('sitemap-{name}.xml', [SitemapDiscoveryController::class, 'shard'])
    ->where('name', '(?:static-urls-sitemap|[a-z0-9-]+-sitemap-(?:0|[1-9][0-9]*))');

Route::get('qr/{hashOrAlias}', [QrCodesController::class, 'redirectToDestination']);

Route::get('contact', [HomeController::class, 'render']);
Route::get('pages/{slugOrId}', [CustomPageController::class, 'show'])->name('public.custom-page');
Route::get('forgot-password', [HomeController::class, 'render']);
Route::get('account/purchases/orders/{order}/receipt', [CustomerOrderPortalController::class, 'receipt'])
    ->whereUuid('order')
    ->middleware(['auth', 'throttle:20,1'])
    ->name('account.purchases.receipt');
Route::get('account/purchases/{any?}', [HomeController::class, 'render'])->where('any', '.*');
Route::get('myportal/orders/{order}/receipt', [CustomerOrderPortalController::class, 'receipt'])
    ->whereUuid('order')
    ->middleware('throttle:20,1')
    ->name('myportal.purchase.receipt');
Route::get('billing/chapa/receipts/{payment}', [ChapaBillingHistoryController::class, 'receipt'])
    ->whereUuid('payment')
    ->middleware(['auth', 'throttle:20,1'])
    ->name('billing.chapa.receipt');
Route::get('myportal', [HomeController::class, 'render'])->name('myportal');
Route::get('myportal/messages/{conversationId?}', [HomeController::class, 'render'])
    ->whereNumber('conversationId');
Route::get('myportal/orders', [HomeController::class, 'render']);
Route::get('myportal/purchases', [HomeController::class, 'render']);
Route::get('myportal/courses/{courseId}', [HomeController::class, 'render'])->whereNumber('courseId');
Route::get('myportal/courses/{courseId}/lessons/{lessonId}', [HomeController::class, 'render'])
    ->whereNumber('courseId')
    ->whereNumber('lessonId');
Route::get('myportal/downloads/{orderId}', [HomeController::class, 'render']);
Route::get('myportal/audio/{orderId}', [HomeController::class, 'render']);
Route::get('myportal/tickets/{ticketPage?}', [HomeController::class, 'render']);
Route::get('my-protal', fn (Request $request) => redirect()->route('myportal', $request->query()));

// Legacy portal slug: /my-portal was renamed to /myportal (header &
// navigation unification, fix #1). Keep old links and bookmarks working:
// any /my-portal path 308s to the same /myportal path, query kept.
Route::get('my-portal/{any?}', function (Request $request, ?string $any = null) {
    $target = '/myportal'.($any ? "/{$any}" : '');
    $query = $request->getQueryString();
    return redirect($query ? "{$target}?{$query}" : $target, 308);
})->where('any', '.*');
Route::redirect('my-order', '/myportal', 302);
Route::redirect('my-order/purchases', '/myportal/purchases', 302);
Route::get('my-order/courses/{courseId}', fn (string $courseId) => redirect("/myportal/courses/{$courseId}", 302))
    ->whereNumber('courseId');
Route::get('my-order/courses/{courseId}/lessons/{lessonId}', fn (string $courseId, string $lessonId) => redirect("/myportal/courses/{$courseId}/lessons/{$lessonId}", 302))
    ->whereNumber('courseId')
    ->whereNumber('lessonId');

Route::get('dashboard/my-products/{product}/course/analytics', [HomeController::class, 'render'])->middleware(['auth', 'verified']);
Route::get('dashboard/messages/{conversationId?}', [HomeController::class, 'render'])
    ->whereNumber('conversationId');

// Keep client-side dashboard/admin URLs from being captured by the public
// `{storeSlug}/services` routes below.
Route::get('dashboard/items/{productId}/course/preview', [HomeController::class, 'render'])
    ->whereNumber('productId')->middleware('auth');
Route::get('dashboard/{any?}', [HomeController::class, 'render'])->where('any', '.*');
// Browser attachment requests do not reliably have Sanctum's Origin/Referer.
Route::get('admin/items/{digitalProduct}/files/{fileEntry}/download', [AdminDigitalProductsController::class, 'downloadFile'])
    ->whereNumber(['digitalProduct', 'fileEntry'])
    ->middleware(['auth', 'verified', 'throttle:30,1'])
    ->name('admin.items.files.download');
Route::get('admin/{any?}', [HomeController::class, 'render'])->where('any', '.*');

Route::get('{linkHash}/img', [LinkImageController::class, 'show']);

Route::get('{storeSlug}/products/{digitalProduct}', [PublicDigitalProductPageController::class, 'show'])
    ->whereNumber('digitalProduct')
    ->name('digital-products.public.show');
Route::get('{storeSlug}/products/{digitalProduct}-{slug}', [PublicDigitalProductPageController::class, 'redirectAlias'])
    ->whereNumber('digitalProduct')
    ->where('slug', '[a-z0-9][a-z0-9-]{0,159}')
    ->name('digital-products.public.alias');
Route::get('{storeSlug}/products/{digitalProduct}/orders/{order}/success', [PublicDigitalProductPageController::class, 'success'])
    ->whereNumber('digitalProduct')
    ->name('digital-products.public.order.success');

// Help Center uses sendBeacon on page leave. Keep CSRF protection active.
Route::post('search-term', [SearchTermController::class, 'storeSearchSession'])
    ->middleware('throttle:30,1');

// Legacy Linket Help KB slugs → BeDesk HC
Route::get('help/articles/{slug}', [LegacyHelpRedirectController::class, 'article']);
Route::get('help/categories/{slug}', [LegacyHelpRedirectController::class, 'category']);

// BLOG (public)
Route::name('blog.')->prefix('blog')->group(function () {
    Route::get('/', [BlogController::class, 'index'])->name('index');
    Route::get('categories', fn () => redirect()->route('blog.index'));
    Route::get('categories/{slug}', [BlogController::class, 'category'])->name('category');
    Route::get('{slug}', [BlogController::class, 'article'])->name('article');
});

// Public creator services. Registered after the blog group so a blog article
// slugged "services" is not swallowed by `{storeSlug}/services`.
//
// Services are a tab on the storefront, like Products and About — there is no
// separate list page. The old list URL still resolves, but sends the visitor
// to that tab so inbound links and search results keep working.
Route::get('{storeSlug}/services', function (string $storeSlug) {
    if ($redirect = app(\App\Stores\Actions\StoreAliasRedirect::class)->services(\App\Stores\Actions\StoreAliasLocation::forRequest($storeSlug))) {
        return $redirect;
    }
    app(PublicCreatorServices::class)->findStore($storeSlug);

    return redirect("/{$storeSlug}?section=services", 301);
})->name('services.public.index');
Route::get('{storeSlug}/services/{service}', [PublicServicePageController::class, 'show'])
    ->name('services.public.show');

// Explicit Linket OAuth browser consent is separately default OFF.
// This inclusion must occur before the storefront fallback.
require __DIR__.'/creator-ai-mcp-oauth.php';

// CATCH ALL ROUTES AND REDIRECT TO HOME
Route::fallback(FallbackRouteController::class);
