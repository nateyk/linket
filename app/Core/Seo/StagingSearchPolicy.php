<?php

namespace App\Core\Seo;

use Common\Core\AppUrl;
use Illuminate\Http\Request;

final class StagingSearchPolicy
{
    private const STAGING_HOST = 'linket.agrigebeya.com';

    public function applies(Request $request): bool
    {
        // Use the configured platform origin, never the incoming Host header alone.
        $origin = app(AppUrl::class)->originalAppUrl;
        $host = strtolower((string) parse_url($origin, PHP_URL_HOST));

        return $host === self::STAGING_HOST
            && !in_array(strtolower($request->getHost()), ['link.et', 'www.link.et'], true);
    }
}
