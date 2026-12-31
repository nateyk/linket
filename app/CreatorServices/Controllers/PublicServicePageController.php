<?php

namespace App\CreatorServices\Controllers;

use App\Biolinks\Resources\BiolinkResource;
use App\Core\Seo\StorefrontMetadata;
use App\CreatorServices\PublicCreatorServices;
use App\CreatorServices\Resources\PublicServiceDetailResource;
use App\Links\Actions\StorefrontPasswordAccess;
use App\Stores\Actions\StoreAliasRedirect;
use App\Stores\Actions\StoreAliasLocation;
use Common\Core\Rendering\RendersClientSideApp;
use Illuminate\Routing\Controller;

class PublicServicePageController extends Controller
{
    use RendersClientSideApp;

    public function show(string $storeSlug, string $service)
    {
        if ($redirect = app(StoreAliasRedirect::class)->service(StoreAliasLocation::forRequest($storeSlug), $service)) {
            return $redirect;
        }

        $store = app(PublicCreatorServices::class)->findStore($storeSlug);
        $creatorService = app(PublicCreatorServices::class)->service($store, $service);
        $passwordAccess = app(StorefrontPasswordAccess::class);
        if (!$passwordAccess->allows($store)) {
            return $this->clientSideResponse($passwordAccess->lockedPage($store));
        }

        $cover = $creatorService->cover;
        $publicCover = $cover?->public && !$cover->password
            ? app(StorefrontMetadata::class)->image($cover->url)
            : null;

        $protected = (bool) $store->password;
        $storeData = (new BiolinkResource($store))->resolve();
        if ($protected) {
            $storeData['password'] = null;
        }

        return $this->clientSideOrPrerenderedResponse([
            'noIndex' => $protected,
            'noPrerender' => $protected,
            'loader' => 'servicePage',
            'pageName' => $protected ? null : 'service-page',
            'data' => [
                'servicePublicCover' => $publicCover,
                'data' => [
                    'store' => $storeData,
                    'appearance' => $store->appearance?->config,
                    'password' => null,
                    'service' => (new PublicServiceDetailResource($creatorService))->resolve(),
                    'inquiry_endpoint' => "/api/v1/public/stores/{$store->id}/services/{$creatorService->slug}/inquiries",
                    'back_url' => rtrim((string) $store->short_url, '/').'?section=services',
                ],
            ],
        ]);
    }
}
