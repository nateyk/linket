<?php

namespace App\Core\Seo;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class SitemapDiscoveryController
{
    public function __construct(
        private CanonicalUrl $urls,
        private CustomSitemapDomain $domains,
        private CustomDomainSitemap $customSitemap,
    ) {}

    public function robots(Request $request): Response
    {
        if (app(StagingSearchPolicy::class)->applies($request)) {
            return response("User-agent: *\nDisallow: /\n", 200, [
                'Content-Type' => 'text/plain; charset=UTF-8',
                'Cache-Control' => 'private, no-store',
            ]);
        }

        $body = "User-agent: *\nDisallow:\n";
        if ($this->isPlatformHost($request)) {
            $body .= "\nSitemap: ".$this->urls->platform('sitemap.xml')."\n";
        }

        if ($domain = $this->domains->resolve($request)) {
            $body .= "\nSitemap: ".$domain->host."/sitemap.xml\n";
        }

        return response($body, 200, ['Content-Type' => 'text/plain; charset=UTF-8', 'Cache-Control' => 'private, no-store']);
    }

    public function index(Request $request): BinaryFileResponse|Response
    {
        if ($this->isPlatformHost($request)) {
            return $this->file($request, 'sitemap-index');
        }

        $domain = $this->domains->resolve($request);
        abort_unless($domain, 404);

        return response($this->customSitemap->render($domain), 200, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function legacy(Request $request, string $name): BinaryFileResponse
    {
        if ($name === 'sitemap-index') {
            return $this->file($request, $name);
        }

        return $this->shard($request, $name);
    }

    public function shard(Request $request, string $name): BinaryFileResponse
    {
        abort_unless(preg_match('/^(?:static-urls-sitemap|[a-z0-9-]+-sitemap-(?:0|[1-9][0-9]*))$/D', $name), 404);

        return $this->file($request, $name);
    }

    private function file(Request $request, string $name): BinaryFileResponse
    {
        abort_unless($this->isPlatformHost($request), 404);
        $path = public_path("storage/sitemaps/$name.xml");
        abort_unless(is_file($path), 404);

        return response()->file($path, ['Content-Type' => 'application/xml; charset=UTF-8', 'Cache-Control' => 'public, max-age=300']);
    }

    private function isPlatformHost(Request $request): bool
    {
        return strcasecmp($request->getHost(), (string) parse_url($this->urls->platform(), PHP_URL_HOST)) === 0;
    }
}
