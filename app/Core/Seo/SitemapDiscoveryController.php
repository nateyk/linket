<?php

namespace App\Core\Seo;

use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class SitemapDiscoveryController
{
    public function __construct(private CanonicalUrl $urls) {}

    public function robots(Request $request): Response
    {
        $body = "User-agent: *\nDisallow:\n";
        if ($this->isPlatformHost($request)) {
            $body .= "\nSitemap: ".$this->urls->platform('sitemap.xml')."\n";
        }

        return response($body, 200, ['Content-Type' => 'text/plain; charset=UTF-8', 'Cache-Control' => 'public, max-age=300']);
    }

    public function index(Request $request): BinaryFileResponse
    {
        return $this->file($request, 'sitemap-index');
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
