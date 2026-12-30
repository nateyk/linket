<?php

namespace App\Core\Seo;

use App\HelpCenter\Models\HcCategory;
use App\HelpCenter\Actions\HcLandingPageLoader;
use Illuminate\Database\Eloquent\Collection;

final class HelpCenterDiscovery
{
    /**
     * Load a bounded public directory in a fixed number of queries. The caller
     * checks the guest Help Center permission before rendering this directory.
     *
     * @return Collection<int, HcCategory>
     */
    public function categories(): Collection
    {
        return app(HcLandingPageLoader::class)->categories(
            HcLandingPageLoader::landingOptions(),
            forGuest: true,
        );
    }
}
