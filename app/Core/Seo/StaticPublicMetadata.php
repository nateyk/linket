<?php

namespace App\Core\Seo;

class StaticPublicMetadata
{
    private const PAGES = [
        'pricing' => [
            'Pricing',
            'Compare Linket plans for creators and choose the features you need to build your storefront and grow your business.',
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

        return view('seo.partials.public-meta', [
            'title' => $title.' - '.settings('branding.site_name'),
            'description' => $description,
            'canonical' => $this->urls->platform($path),
        ])->render();
    }

    /** @return array<string, string> */
    public function all(): array
    {
        return array_map(fn (string $path) => $this->render($path), array_combine(
            array_keys(self::PAGES), array_keys(self::PAGES),
        ));
    }
}
