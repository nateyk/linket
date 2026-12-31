<?php

namespace App\Links\Controllers;

use App\Core\Seo\HelpCenterMetadata;
use App\Core\Seo\HelpCenterDiscovery;
use App\HelpCenter\Actions\HcLandingPageLoader;
use App\Http\Controllers\LandingPageController;
use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use App\QrCodes\Controllers\QrCodesController;
use App\Stores\Actions\StoreAliasRedirect;
use App\Stores\Actions\StoreAliasLocation;
use App\Links\Actions\LinkeablePublicPolicy;
use App\Analytics\Actions\LogTrackedEvent;
use App\Entitlements\Entitlements;
use App\Biolinks\Models\Biolink;
use App\Folders\Models\Folder;
use App\Links\Models\Link;
use App\Links\Models\Linkeable;
use Common\Core\AppUrl;
use Common\Core\Rendering\RendersClientSideApp;
use Common\Domains\Actions\MaybeShowCustomDomainsConnectedMessage;
use Illuminate\Http\RedirectResponse;
use Illuminate\Routing\Controller;
use Illuminate\Support\Str;

class FallbackRouteController extends Controller
{
    use RendersClientSideApp;

    const CLIENT_ROUTES = [
        'dashboard',
        'folders',
        'admin',
        'billing',
        'workspace',
        'contact',
        'help',
        'blog',
        'update',
        'pages',
        'login',
        'register',
        'forgot-password',
        'password',
    ];

    const LINKEABLE_ROUTES = ['qr', 'img', '+'];

    public function __invoke(string $path = '')
    {
        $parts = $this->parsePath($path);

        // if any linkeable matches the url, handle it
        if ($parts) {
            if ($response = $this->resolvePublicPath($parts, $path)) {
                return $response;
            }
        }

        // show custom domain connection message, if needed
        $msgResponse = (new MaybeShowCustomDomainsConnectedMessage())->execute();
        if ($msgResponse) {
            return $msgResponse;
        }

        // show landing page if we are on the root url
        if (!$path || $path === '/') {
            return app(LandingPageController::class)->show();
        }

        // Keep known React routes working on hard refresh. Unmatched public
        // URLs must not return a successful response for the SPA's 404 page.
        $path = trim($path, '/');
        if ($response = $this->helpCenterRecordResponse($path)) {
            return $response;
        }

        if ($path === 'pricing') {
            return app(\App\Core\Seo\PricingPageController::class)->show();
        }

        if ($this->isKnownClientPath($path)) {
            return $this->clientSideResponse();
        }

        return $this->clientSideResponse(['noIndex' => true])
            ->setStatusCode(404);
    }

    /**
     * Validate the record selected by the React route without loading article
     * bodies or replacing the existing API authorization. Non-public records
     * retain the client shell for authorized readers, but cannot be indexed.
     */
    private function helpCenterRecordResponse(string $path): ?\Illuminate\Http\Response
    {
        $parts = explode('/', $path);
        if (!in_array($parts[0], ['hc', 'help'], true)) {
            return null;
        }

        $metadata = app(HelpCenterMetadata::class);
        if (count($parts) === 1) {
            return $this->helpCenterLandingResponse($metadata);
        }

        $type = $parts[1] ?? null;
        $count = count($parts);
        if ($type === 'articles' && $count >= 4 && $count <= 6) {
            $id = $count === 4 ? $parts[2] : $parts[4];
            if ($id === 'f7fy8bxf0e18' && request('settingsPreview') === 'true') {
                return $this->clientSideResponse(['noIndex' => true]);
            }
            $model = HcArticle::query();
        } elseif ($type === 'categories' && in_array($count, [4, 5], true)) {
            $id = $count === 4 ? $parts[2] : $parts[3];
            $model = HcCategory::query();
        } else {
            return null;
        }

        if (!ctype_digit($id) || !$model->whereKey($id)->exists()) {
            return $this->clientSideResponse(['noIndex' => true])->setStatusCode(404);
        }

        return $this->helpCenterShell($type === 'articles'
            ? $metadata->article((int) $id)
            : $metadata->category((int) $id));
    }

    private function helpCenterLandingResponse(HelpCenterMetadata $metadata): \Illuminate\Http\Response
    {
        $seoTags = $metadata->landing();
        if ($seoTags === null) {
            return $this->helpCenterShell(null);
        }

        $categories = app(HelpCenterDiscovery::class)->categories();
        $discovery = view('seo.help-discovery', ['categories' => $categories])->render();

        // Only seed the guest directory for guests: signed-in readers can
        // have a different role and must load their own authorized data.
        if (auth()->check()) {
            return $this->helpCenterShell($seoTags, $discovery);
        }

        $data = app(HcLandingPageLoader::class)->loadData(
            HcLandingPageLoader::landingOptions(),
            forGuest: true,
            categories: $categories,
        );

        return $this->clientSideResponse([
            'loader' => 'hcLandingPage',
            'data' => $data + ['seoTags' => $seoTags, 'publicHelpDiscovery' => $discovery],
        ]);
    }

    private function helpCenterShell(?string $seoTags, ?string $discovery = null): \Illuminate\Http\Response
    {
        return $this->clientSideResponse([
            'noIndex' => $seoTags === null,
            'data' => $seoTags === null ? [] : array_filter([
                'seoTags' => $seoTags,
                'publicHelpDiscovery' => $discovery,
            ]),
        ]);
    }

    private function isKnownClientPath(string $path): bool
    {
        // Private route families have their own client-side authorization and
        // routing. Keep those contracts intact rather than duplicating every
        // nested dashboard route on the server.
        if (request()->is(
            'dashboard', 'dashboard/*', 'admin', 'admin/*',
            'agent', 'agent/*', 'account-settings', 'account-settings/*',
            'billing', 'billing/*', 'workspace', 'workspace/*',
            'folders', 'folders/*',
        )) {
            return true;
        }

        return preg_match(
            '~^(?:pricing|login|register|forgot-password|verify-email|suspended'
            . '|password/reset/[^/]+|notifications(?:/settings)?'
            . '|checkout/[^/]+/[^/]+(?:/chapa/return|/stripe/done|/paypal/done)?'
            . '|link-pages/[^/]+/preview|pages/[^/]+/[^/]+'
            . '|(?:hc|help)(?:/search/[^/]+|/tickets(?:/[^/]+)?'
            . '|/articles/[^/]+/[^/]+(?:/[^/]+){0,2}'
            . '|/categories/[^/]+/[^/]+(?:/[^/]+)?)?)$~iD',
            $path,
        ) === 1;
    }

    private function resolvePublicPath(array $parts, string $path)
    {
        $linkeable = $this->findLinkeable($parts['backHalf']);
        // Exact single-segment paths only; never QR, dashboard, arbitrary suffixes or subdomain shorthand.
        if ($parts['route'] === null && trim($path, '/') === $parts['backHalf']) {
            $redirect = app(StoreAliasRedirect::class)->storefront(StoreAliasLocation::forRequest($parts['backHalf']), $linkeable);
            if ($redirect) {
                return $redirect;
            }
        }

        return $linkeable ? $this->handleLinkeable($linkeable, $parts['route']) : null;
    }

    protected function findLinkeable(string $backHalf): Linkeable|null
    {
        if ($link = Link::findForRendering($backHalf)) {
            return $link;
        } elseif ($biolink = Biolink::findForRendering($backHalf)) {
            return $biolink;
        } elseif ($folder = Folder::findForRendering($backHalf)) {
            return $folder;
        }

        return null;
    }

    public function handleLinkeable(
        Linkeable $linkeable,
        string|null $route = null,
    ) {
        $linkeable->loadRelationsForRendering();

        if (!app(LinkeablePublicPolicy::class)->isAccessible($linkeable)) {
            abort(403);
        }

        // QR image requests and the '+' dashboard shortcut are not visits
        // to the public profile. Likewise, editor owner previews are excluded.
        if ($route === null && !$this->isOwnerPreview($linkeable)) {
            (new LogTrackedEvent())->execute($linkeable);
        }

        if ($route === 'qr' && ($qrCode = $linkeable->qrCode)) {
            return app(QrCodesController::class)->renderQrCode($qrCode);
        }

        if ($route === '+') {
            $uri = match ($linkeable::MODEL_TYPE) {
                Link::MODEL_TYPE => 'links',
                Biolink::MODEL_TYPE => 'biolinks',
                Folder::MODEL_TYPE => 'folders',
            };
            return redirect(url("dashboard/$uri/$linkeable->id"));
        }

        return $this->getLinkeableResponse($linkeable);
    }

    protected function getLinkeableResponse(Linkeable $linkeable)
    {
        $renderType = $linkeable->getRenderType();

        $redirectHeaders = [
            'Cache-Control' => 'no-cache, no-store',
            'Expires' => -1,
        ];

        if ($renderType === Linkeable::RENDER_TYPE_REDIRECT) {
            return new RedirectResponse(
                $linkeable->getFinalDestinationUrl(),
                301,
                $redirectHeaders,
            );
        } elseif ($renderType === Linkeable::RENDER_TYPE_REDIRECT_WITH_DELAY) {
            $data = $linkeable->getFrontendRenderData();
            $data['pixelsEnabled'] = $this->pixelsEnabledForLinkeable($linkeable);
            return response()->view(
                'redirects.direct',
                $data,
                301,
                $redirectHeaders,
            );
        }

        $data = $linkeable->getFrontendRenderData();
        $privatePage = (bool) $linkeable->password || request()->query->has('preview');
        $noIndexStore = $linkeable instanceof \App\Stores\Models\Store
            && \App\Core\Seo\StorefrontMetadata::hiddenFromSearch($linkeable);
        if ($linkeable->password && ($data['pageName'] ?? null) === 'biolink-page') {
            unset($data['pageName']);
        }
        if (!$privatePage && !$noIndexStore && $linkeable instanceof \App\Stores\Models\Store) {
            $data = app(\App\Core\Seo\StorefrontSchema::class)->attach($linkeable, $data);
        }
        // A rotator has no stable selected destination to index.
        if ($linkeable instanceof Folder && $linkeable->rotator) {
            $privatePage = true;
            unset($data['pageName']);
        }

        return $this->clientSideOrPrerenderedResponse([
            'loader' => 'linkeablePage',
            // The editor frames this page with ?preview=1 — the crawler
            // prerender is for search/social scrapers, never for that
            // request, even when it arrives with a crawler user agent (A-20).
            'noPrerender' => $privatePage || $noIndexStore,
            'noIndex' => $privatePage || $noIndexStore,
            ...$data,
        ]);
    }

    /**
     * The store editor frames this page (?preview=1) for its phone
     * preview; an owner viewing their own draft is not a click. Visitors
     * adding ?preview=1 still count — only the owner's session skips.
     */
    private function isOwnerPreview(Linkeable $linkeable): bool
    {
        if (!request()->boolean('preview') || !auth()->check()) {
            return false;
        }

        $ownerId = $linkeable->workspace_id
            ? \DB::table('workspaces')->where('id', $linkeable->workspace_id)->value('owner_id')
            : $linkeable->user_id;

        return $ownerId && (int) $ownerId === (int) auth()->id();
    }

    private function pixelsEnabledForLinkeable(Linkeable $linkeable): bool
    {
        $ownerId = $linkeable->workspace_id
            ? \DB::table('workspaces')->where('id', $linkeable->workspace_id)->value('owner_id')
            : $linkeable->user_id;
        $owner = $ownerId ? \App\Models\User::find($ownerId) : null;

        return $owner
            ? app(Entitlements::class)->enabled(
                $owner,
                'tracking_pixels_enabled',
            )
            : true;
    }

    protected function parsePath(string $path = ''): array|null
    {
        $host = request()->getHost();
        if (
            settings('links.subdomain_matching') &&
            !app(AppUrl::class)->envAndCurrentHostsAreEqual &&
            substr_count($host, '.') >= 2 &&
            (!$path || in_array($path, self::LINKEABLE_ROUTES))
        ) {
            return [
                'backHalf' => explode('.', $host)[0],
                'route' => $path,
            ];
        }

        if ($path) {
            $parts = explode('/', $path);
            // site.com/kd02lk+
            if (Str::endsWith($path, '+')) {
                $parts[0] = rtrim($parts[0], '+');
                $parts[1] = '+';
            }
            if (!$this->isClientRoute($parts)) {
                return [
                    'backHalf' => $parts[0],
                    'route' => $parts[1] ?? null,
                ];
            }
        }

        return null;
    }

    protected function isClientRoute(array $parts): bool
    {
        if (
            count($parts) === 2 &&
            in_array($parts[1], self::LINKEABLE_ROUTES)
        ) {
            return false;
        }

        return count($parts) != 1 || in_array($parts[0], self::CLIENT_ROUTES);
    }
}
