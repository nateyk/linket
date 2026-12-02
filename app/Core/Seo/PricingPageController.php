<?php

namespace App\Core\Seo;

use Common\Billing\Products\ProductsController;
use Common\Core\Rendering\RendersClientSideApp;
use Illuminate\Http\Request;

final class PricingPageController
{
    use RendersClientSideApp;

    public function show()
    {
        // Use the same visibility filters, feature lists and FAQ as the public UI.
        $request = Request::create('/pricing', 'GET', ['fields_preset' => 'pricing-page']);
        $plans = app(ProductsController::class)->index($request)
            ->response($request)->getData(true);

        return $this->clientSideOrPrerenderedResponse([
            'pageName' => 'pricing',
            'data' => [
                'seoTags' => app(StaticPublicMetadata::class)->render('pricing'),
                'publicPricing' => $plans,
            ],
        ]);
    }
}
