<?php

namespace App\Core\Seo;

use RalphJSmit\Laravel\SEO\Support\SEOData;

class StaticPublicMetadata
{
    private const PAGES = [
        'pricing' => [
            'Creator Pricing',
            'Compare Linket Free and Pro plans, storefront features, limits and current fees before choosing a plan for your digital business.',
        ],
        'contact' => [
            'Contact us',
            'Contact the Linket team for questions about your account, storefront or services.',
        ],
    ];

    public function __construct(private CanonicalUrl $urls) {}

    public function render(string $path): ?string
    {
        if (!isset(self::PAGES[$path])) {
            return null;
        }

        [$title, $description] = self::PAGES[$path];

        $siteName = settings('branding.site_name');
        $canonical = $this->urls->platform($path);

        return seo(new SEOData(
            title: $title.' - '.$siteName,
            description: $description,
            url: $canonical,
            canonical_url: $canonical,
            enableTitleSuffix: false,
            site_name: $siteName,
        ))->render();
    }

    /** @return array<string, string> */
    public function all(): array
    {
        return array_map(fn (string $path) => $this->render($path), array_combine(
            array_keys(self::PAGES), array_keys(self::PAGES),
        ));
    }
}
