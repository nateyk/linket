<?php

namespace App\Http\Middleware;

use Common\Core\AppUrl;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class CanonicalPlatformHost
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (! in_array($request->method(), ['GET', 'HEAD'], true)) {
            return $next($request);
        }

        if (strtolower($request->getHost()) !== 'www.link.et') {
            return $next($request);
        }

        if (rtrim(app(AppUrl::class)->originalAppUrl, '/') !== 'https://link.et') {
            return $next($request);
        }

        return redirect()->away('https://link.et'.$request->getRequestUri(), 301);
    }
}
