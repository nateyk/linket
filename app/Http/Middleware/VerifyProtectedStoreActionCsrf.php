<?php

namespace App\Http\Middleware;

use App\Stores\Models\Store;
use Closure;
use Common\Core\Middleware\VerifyCsrfToken;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class VerifyProtectedStoreActionCsrf
{
    public function handle(Request $request, Closure $next): Response
    {
        $store = $request->route('biolink');
        abort_unless($store instanceof Store, 404);

        // Public checkout and inquiry endpoints also support anonymous API clients.
        // Password-protected actions use a browser session and require CSRF protection.
        if ($store->password) {
            return app(VerifyCsrfToken::class)->handle($request, $next);
        }

        return $next($request);
    }
}
