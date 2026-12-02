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
                'title' => 'About Linket | Storefronts for creators in Ethiopia',
                'description' => 'Learn what you can publish on Linket, how creator plans and Chapa payments work, and where to get support.',
                'canonical' => $urls->platform('features/about-linket'),
                'image' => $customImage ? asset($customImage) : $urls->platform('images/linket-share.png'),
            ],
        ]);
    }
}
