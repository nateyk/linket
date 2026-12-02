<?php

namespace App\Core\Seo;

use Illuminate\Contracts\View\View;
use Illuminate\Http\Request;

final class CreatorGuideController
{
    public function __invoke(Request $request, CanonicalUrl $urls, string $guide): View
    {
        $host = (string) parse_url($urls->platform(), PHP_URL_HOST);
        abort_unless(strcasecmp($request->getHost(), $host) === 0, 404);

        $guides = config('creator-guides');
        abort_unless(isset($guides[$guide]), 404);

        return view('seo.creator-guide', [
            'page' => $guides[$guide],
            'related' => array_diff_key($guides, [$guide => true]),
            'urls' => $urls,
            'canonical' => $urls->platform('features/'.$guide),
        ]);
    }
}
