<?php

namespace App\Core\Seo;

use App\Stores\Models\Store;
use Common\Domains\CustomDomain;

class CustomDomainSitemap
{
    private const MAX_URLS = 50000;
    private const MAX_BYTES = 52428800;

    public function __construct(
        private StorefrontSitemapEligibility $eligibility,
        private CanonicalUrl $urls,
    ) {}

    public function render(CustomDomain $domain): string
    {
        $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n"
            .'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'."\n";
        $count = 0;
        foreach ($this->locations($domain) as $location) {
            $xml .= '<url><loc>'.htmlspecialchars($location, ENT_XML1 | ENT_QUOTES, 'UTF-8')."</loc></url>\n";
            $count++;
            // Fail closed rather than publishing an incomplete or oversized XML.
            abort_if($count > self::MAX_URLS || strlen($xml) + 9 > self::MAX_BYTES, 503);
        }

        return $xml.'</urlset>';
    }

    private function locations(CustomDomain $domain): iterable
    {
        foreach ($this->eligibility->query($domain)->lazyById(100) as $store) {
            if ($this->eligibility->allows($store, $domain)) {
                yield from $this->storeLocations($store, $domain);
            }
        }
    }

    private function storeLocations(Store $store, CustomDomain $domain): iterable
    {
        $data = [
            'back_half' => $store->back_half,
            'domain_id' => $store->domain_id,
            'domain' => ['host' => $domain->host],
        ];
        if (!StorefrontMetadata::hiddenFromSearch($store)) {
            yield $this->urls->storefront($data);
        }

        foreach ($store->digitalProducts()->publiclyListed()
            ->where('digital_products.user_id', $store->user_id)
            ->where('digital_products.workspace_id', $store->workspace_id)
            ->select(['digital_products.id', 'digital_products.seo_noindex', 'digital_products.pending_review_snapshot'])
            ->orderBy('digital_products.id')->cursor() as $product) {
            if (!ProductSearchOverrides::noindex($product)) {
                yield $this->urls->product($data, $product->id);
            }
        }

        foreach ($store->creatorServices()->published()
            ->where('user_id', $store->user_id)
            ->where('workspace_id', $store->workspace_id)->orderBy('id')->cursor() as $service) {
            yield $this->urls->service($data, $service->slug);
        }
    }
}
