<?php

namespace App\CreatorServices\Controllers;

use App\Biolinks\Resources\BiolinkResource;
use App\Core\Seo\StorefrontMetadata;
use App\CreatorServices\PublicCreatorServices;
use App\CreatorServices\Resources\PublicServiceDetailResource;
use Common\Core\Rendering\RendersClientSideApp;
use Illuminate\Routing\Controller;

class PublicServicePageController extends Controller
{
    use RendersClientSideApp;

    public function show(string $storeSlug, string $service)
    {
        $store = app(PublicCreatorServices::class)->findStore($storeSlug);
        $creatorService = app(PublicCreatorServices::class)->service($store, $service);

        $cover = $creatorService->cover;
        $publicCover = $cover?->public && !$cover->password
            ? app(StorefrontMetadata::class)->image($cover->url)
            : null;

        return $this->clientSideOrPrerenderedResponse([
            'loader' => 'servicePage',
            'pageName' => 'service-page',
            'data' => [
                'servicePublicCover' => $publicCover,
                'data' => [
                    'store' => (new BiolinkResource($store))->resolve(),
                    'appearance' => $store->appearance?->config,
                    'password' => $store->password ? \App\Links\Models\Link::PLACEHOLDER_PASSWORD : null,
                    'service' => (new PublicServiceDetailResource($creatorService))->resolve(),
                    'inquiry_endpoint' => "/api/v1/public/stores/{$store->id}/services/{$creatorService->slug}/inquiries",
                    'back_url' => rtrim((string) $store->short_url, '/').'?section=services',
                ],
            ],
        ]);
    }
}
