<?php

namespace App\Core\Seo;

use Illuminate\Contracts\View\View;
use Illuminate\Http\Request;

final class CreatorGuideController
{
    public function __invoke(Request $request, CanonicalUrl $urls, string $guide, string $locale = 'en'): View
    {
        $host = (string) parse_url($urls->platform(), PHP_URL_HOST);
        abort_unless(strcasecmp($request->getHost(), $host) === 0, 404);

        $amharic = config('creator-guides-am');
        $localized = $locale === 'am';
        $guidePath = $localized ? 'am/features/' : 'features/';
        $guides = $localized ? $amharic : config('creator-guides');
        abort_unless(isset($guides[$guide]), 404);

        return view('seo.creator-guide', [
            'page' => $guides[$guide],
            'related' => array_diff_key($guides, [$guide => true]),
            'urls' => $urls,
            'canonical' => $urls->platform($guidePath.$guide),
            'guidePath' => $guidePath,
            'guideLanguage' => $locale,
            'alternateLanguages' => isset($amharic[$guide]) ? [
                'en' => $urls->platform('features/'.$guide),
                'am' => $urls->platform('am/features/'.$guide),
            ] : [],
        ]);
    }
}
