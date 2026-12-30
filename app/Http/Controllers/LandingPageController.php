<?php

namespace App\Http\Controllers;

use App\Links\Models\Link;
use App\Analytics\Models\TrackedEvent;
use App\Models\User;
use App\QrCodes\Models\QrCode;
use Common\Billing\Models\Product;
use Common\Billing\Products\ProductResource;
use Common\Core\Rendering\RendersClientSideApp;
use Common\API\ExcludeRoutesFromPublicDocs;
use Illuminate\Routing\Controller;

/**
 * @tags Landing Page
 */
#[ExcludeRoutesFromPublicDocs]
class LandingPageController extends Controller
{
    use RendersClientSideApp;

    /**
     * Show the landing page.
     *
     * @operationId showLandingPage
     */
    public function show()
    {
        $products = Product::with(['permissions', 'prices'])
            ->orderBy('position', 'asc')
            ->simplePaginate(15);

        $sections = settings('landingPage.sections');
        if ($sections === null) {
            $defaults = collect(require resource_path('defaults/default-settings.php'));
            $landingPage = json_decode($defaults->firstWhere('name', 'landingPage')['value'], true);
            $sections = $landingPage['sections'] ?? [];
        }

        // Admin uploads can replace the stock screenshot without updating
        // its original Mela Studio alt text. Only correct that exact stale
        // default on a replacement image, preserving custom descriptions.
        foreach ($sections as &$section) {
            $src = $section['showcaseImage']['src'] ?? null;
            if (
                is_string($src) && $src !== '' &&
                ltrim((string) parse_url($src, PHP_URL_PATH), '/') !== 'linket-mela-storefront.png' &&
                ($section['imageAlt'] ?? null) === 'Mela Studio storefront with its profile and three design products'
            ) {
                $section['imageAlt'] = 'Linket storefront preview with a creator profile and product listings';
            }
        }
        unset($section);

        return $this->clientSideOrPrerenderedResponse([
            'pageName' => 'landing-page',
            'loader' => 'landingPage',
            'data' => [
                'stats' => [
                    'links' => Link::query()->count(),
                    'qrCodes' => QrCode::query()->count(),
                    'clicks' => TrackedEvent::query()->count(),
                    'users' => User::query()->count(),
                ],
                'sections' => $sections,
                'products' => ProductResource::collection($products)
                    ->response(request())
                    ->getData(true),
            ],
        ]);
    }
}
