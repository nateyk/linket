<?php

namespace Common\Core\Rendering;

use Jaybizzle\CrawlerDetect\CrawlerDetect;

class CrawlerDetector
{
    protected bool|null $isCrawler = null;

    public function isCrawler(): bool
    {
        if ($this->isCrawler !== null) {
            return $this->isCrawler;
        }

        // Isolated browser QA must receive the SPA rather than the SEO prerender.
        // Playwright's client hints can still look like a crawler.
        if ($this->isIsolatedBrowserQa()) {
            return $this->isCrawler = false;
        }

        return $this->isCrawler =
            request()->isMethod('GET') &&
            (request()->query->has('_escaped_fragment_') ||
                request()->server->get('X-BUFFERBOT') ||
                $this->isSearchOrPreviewAgent() ||
                (new CrawlerDetect())->isCrawler());
    }

    private function isSearchOrPreviewAgent(): bool
    {
        // This controls the rendering strategy only. Routes enforce access independently.
        return preg_match(
            '~(?<![\\w-])(?:Googlebot|bingbot|OAI-SearchBot|facebookexternalhit|Twitterbot|LinkedInBot)(?=[/;\\s)]|$)~i',
            (string) request()->userAgent(),
        ) === 1;
    }

    private function isIsolatedBrowserQa(): bool
    {
        if (!app()->environment('testing') || getenv('LINKET_ISOLATED_E2E') !== '1') {
            return false;
        }

        $host = parse_url((string) config('app.url'), PHP_URL_HOST);
        $connection = config('database.default');

        return in_array($host, ['127.0.0.1', 'localhost'], true) &&
            config("database.connections.{$connection}.database") === 'belink_test';
    }
}
