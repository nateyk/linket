<?php

namespace App\Http\Middleware;

use App\Core\Seo\StagingSearchPolicy;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class ProtectStagingSearch
{
    public function handle(Request $request, Closure $next): Response
    {
        if (!app(StagingSearchPolicy::class)->applies($request)) {
            return $next($request);
        }

        $sitemap = preg_match('~^(?:sitemap(?:-[^/]+)?|storage/sitemaps/[^/]+)\.xml$~iD', $request->path());
        $response = $sitemap ? response('', 404) : $next($request);
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        if ($sitemap || str_contains((string) $response->headers->get('Content-Type'), 'text/html')) {
            $response->headers->set('Cache-Control', 'private, no-store');
        }

        $content = $response->getContent();
        if (is_string($content) && str_contains((string) $response->headers->get('Content-Type'), 'text/html')) {
            if (!preg_match('~<meta\b[^>]*\bname=["\']robots["\'][^>]*\bcontent=["\'][^"\']*\bnoindex\b~i', $content)) {
                $content = preg_replace(
                    '~(<head\b[^>]*>)~i',
                    '$1<meta name="robots" content="noindex, nofollow" data-keep="true">',
                    $content,
                    1,
                );
                $response->setContent($content);
                $response->headers->remove('Content-Length');
            }
        }

        return $response;
    }
}
