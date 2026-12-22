<?php

namespace App\Core\Seo;

use Illuminate\Contracts\View\View;
use Illuminate\Http\Request;

final class AboutLinketController
{
    public function __invoke(Request $request, CanonicalUrl $urls): View
    {
        $host = (string) parse_url($urls->platform(), PHP_URL_HOST);
        abort_unless(strcasecmp($request->getHost(), $host) === 0, 404);

        $customImage = settings('branding.social_image');

        return view('seo.about-linket', [
            'urls' => $urls,
            'guides' => config('creator-guides'),
            'pageMeta' => [
                'title' => 'About Linket | Digital Business Platform in Ethiopia',
                'description' => 'Discover how Ethiopian creators, teachers and small businesses can sell downloads and courses, list services and share a Linket storefront.',
                'canonical' => $urls->platform('features/about-linket'),
                'image' => $customImage ? ($urls->imageUrl(asset($customImage)) ?? asset($customImage)) : $urls->platform('images/linket-share.png'),
            ],
        ]);
    }
}
