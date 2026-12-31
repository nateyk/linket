<?php

namespace App\Storefront\Controllers;

use App\Biolinks\Resources\BiolinkResource;
use App\Core\Seo\CanonicalUrl;
use App\Core\Seo\ProductMetadata;
use App\Core\Seo\ProductSearchOverrides;
use App\Links\Actions\StorefrontPasswordAccess;
use App\Links\Exceptions\LinkRedirectFailed;
use App\Payments\ChapaPaymentFulfillment;
use App\Storefront\Actions\RecordProductView;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\PublicDigitalProducts;
use App\Stores\Actions\StoreAliasRedirect;
use App\Stores\Actions\StoreAliasLocation;
use App\Storefront\Resources\PublicDigitalProductResource;
use App\Storefront\Resources\PublicStorefrontOrderResource;
use Common\Core\Rendering\RendersClientSideApp;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;

class PublicDigitalProductPageController extends Controller
{
    use RendersClientSideApp;

    public function show(string $storeSlug, DigitalProduct $digitalProduct)
    {
        if ($redirect = app(StoreAliasRedirect::class)->product(StoreAliasLocation::forRequest($storeSlug), $digitalProduct)) {
            return $redirect;
        }

        $biolink = app(PublicDigitalProducts::class)->findBiolink($storeSlug);
        $product = app(PublicDigitalProducts::class)->product($biolink, $digitalProduct);
        $passwordAccess = app(StorefrontPasswordAccess::class);
        if (!$passwordAccess->allows($biolink)) {
            return $this->clientSideResponse($passwordAccess->lockedPage($biolink));
        }

        app(RecordProductView::class)->execute($product);

        $noindex = ProductSearchOverrides::noindex($product);
        $protected = (bool) $biolink->password;
        $storeData = (new BiolinkResource($biolink))->resolve();
        if ($protected) {
            $storeData['password'] = null;
        }

        return $this->clientSideOrPrerenderedResponse([
            'noIndex' => $noindex || $protected,
            'noPrerender' => $noindex || $protected,
            'loader' => 'digitalProductPage',
            'pageName' => $protected ? null : 'digital-product',
            'data' => [
                'productCover' => app(ProductMetadata::class)->publicCover($product->cover),
                'data' => [
                    'biolink' => $storeData,
                    'appearance' => $biolink->appearance?->config,
                    'creator' => ['name' => $product->creator->name],
                    'product' => (new PublicDigitalProductResource($product))->resolve(),
                    'checkout_endpoint' => "/api/v1/public/biolinks/{$biolink->id}/digital-products/{$product->id}/checkout",
                    'reviews_enabled' => (bool) settings('storefront.reviews_enabled', false),
                    'back_url' => $biolink->short_url,
                ],
            ],
        ]);
    }

    public function redirectAlias(string $storeSlug, DigitalProduct $digitalProduct): RedirectResponse
    {
        if ($redirect = app(StoreAliasRedirect::class)->product(StoreAliasLocation::forRequest($storeSlug), $digitalProduct)) {
            return $redirect;
        }

        $public = app(PublicDigitalProducts::class);
        $store = $public->findBiolink($storeSlug);
        abort_if($store->password, 404);
        $product = $public->product($store, $digitalProduct);
        $canonical = app(CanonicalUrl::class)->product((new BiolinkResource($store))->resolve(), $product->id);

        return redirect()->away($canonical, 301)->header('Cache-Control', 'no-store');
    }

    public function success(Request $request, string $storeSlug, int $digitalProduct, string $order)
    {
        // Verify the exact order and payment reference before resolving a
        // historical storefront URL. Never redirect a private receipt token.
        $storefrontOrder = StorefrontOrder::query()
            ->where('uuid', $order)
            ->where('digital_product_id', $digitalProduct)
            ->firstOrFail();

        $paymentReference = $storefrontOrder->chapa_tx_ref
            ? $request->string('tx_ref')
            : $request->string('session_id');
        $expectedReference = $storefrontOrder->chapa_tx_ref
            ?: $storefrontOrder->stripe_checkout_session_id;
        abort_unless($expectedReference && hash_equals((string) $expectedReference, (string) $paymentReference), 403);

        $public = app(PublicDigitalProducts::class);
        try {
            $biolink = $public->findReceiptBiolink($storeSlug, (int) $storefrontOrder->biolink_id);
            $product = $public->productForOrder($biolink, $digitalProduct);
        } catch (LinkRedirectFailed) {
            // Private receipt tokens must never follow an expiration or
            // click-limit retargeting URL from the public storefront policy.
            abort(404);
        }
        $storefrontOrder->load(['product', 'entitlements.file']);

        app(ChapaPaymentFulfillment::class)->syncPendingStorefrontOrder($storefrontOrder);
        $storefrontOrder->refresh()->load(['product', 'entitlements.file', 'latestPaymentAttempt']);

        return $this->clientSideOrPrerenderedResponse([
            'loader' => 'digitalProductOrderSuccessPage',
            'pageName' => 'digital-product-order-success',
            'noPrerender' => true,
            'data' => [
                'data' => [
                    'biolink' => (new BiolinkResource($biolink))->resolve(),
                    'appearance' => $biolink->appearance?->config,
                    'creator' => ['name' => $product->creator->name],
                    'product' => (new PublicDigitalProductResource($product))->resolve(),
                    'order' => (new PublicStorefrontOrderResource($storefrontOrder))->resolve(),
                    'retry_url' => route('digital-products.public.show', [
                        'storeSlug' => $biolink->back_half,
                        'digitalProduct' => $product->id,
                        'checkout' => 'cancelled',
                    ]),
                    'status_endpoint' => "/api/v1/public/biolinks/{$biolink->id}/digital-products/{$product->id}/orders/{$storefrontOrder->uuid}?" . ($storefrontOrder->chapa_tx_ref ? 'tx_ref=' . urlencode((string) $request->string('tx_ref')) : 'session_id=' . urlencode((string) $request->string('session_id'))),
                    'back_url' => $biolink->short_url,
                ],
            ],
        ])->header('X-Robots-Tag', 'noindex, nofollow')
            ->header('Cache-Control', 'private, no-store');
    }
}
