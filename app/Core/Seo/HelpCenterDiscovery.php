<?php

namespace App\Core\Seo;

use App\HelpCenter\Models\HcCategory;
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
        $articles = static fn ($query) => $query->visibleToAudience(forGuest: true)->limit(10);

        return HcCategory::query()
            ->rootOnly()
            ->filterByVisibleToRole(forGuest: true)
            ->orderByPosition()
            ->limit(10)
            ->with([
                'articles' => static fn ($query) => $articles($query)->whereDoesntHave('sections'),
                'sections' => static fn ($query) => $query
                    ->filterByVisibleToRole(forGuest: true)
                    ->select(['categories.id', 'categories.name', 'categories.parent_id'])
                    ->limit(10)
                    ->with(['articles' => $articles]),
            ])
            ->get(['categories.id', 'categories.name', 'categories.parent_id']);
    }
}
