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
        if (
            ($request->isMethod('GET') || $request->isMethod('HEAD'))
            && strtolower($request->getHost()) === 'www.link.et'
            && rtrim(app(AppUrl::class)->originalAppUrl, '/') === 'https://link.et'
        ) {
            return redirect()->away('https://link.et'.$request->getRequestUri(), 301);
        }

        return $next($request);
    }
}
