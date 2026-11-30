<?php

namespace App\Core;

use App\Biolinks\Models\Biolink;
use App\Core\Seo\CanonicalUrl;
use App\Core\Seo\StorefrontSitemapEligibility;
use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use App\HelpCenter\Policies\HcArticlePolicy;
use App\Storefront\Models\DigitalProduct;
use Common\Admin\Sitemap\BaseSitemapGenerator;
use Common\Pages\CustomPage;
use Illuminate\Database\Eloquent\Model;

class SitemapGenerator extends BaseSitemapGenerator
{
    protected function getAppQueries(): array
    {
        $queries = [];
        if (app(HcArticlePolicy::class)->index(null)) {
            $queries = [
                // Sitemaps are public even when an admin triggers generation.
                HcArticle::query()->visibleToAudience(forGuest: true)->select(['id', 'title', 'updated_at']),
                HcCategory::query()->filterByVisibleToRole(forGuest: true)->select(['id', 'name', 'updated_at']),
            ];
        }

        $queries[] = app(StorefrontSitemapEligibility::class)->query();

        $queries[] = DigitalProduct::query()->publiclyListed()->with([
            'biolinks' => fn ($relation) => $relation->whereIn($relation->getRelated()->qualifyColumn('id'), app(StorefrontSitemapEligibility::class)->query()->select('id'))->with(['user.roles', 'user.subscriptions', 'user.bans', 'rules']),
        ]);

        return $queries;
    }

    protected function isModelEligible(Model $model): bool
    {
        return !($model instanceof Biolink) || app(StorefrontSitemapEligibility::class)->allows($model);
    }

    protected function getModelUrls(Model $model): iterable
    {
        if (!$model instanceof DigitalProduct) {
            yield from parent::getModelUrls($model);
            return;
        }

        $eligibility = app(StorefrontSitemapEligibility::class);
        $urls = app(CanonicalUrl::class);
        foreach ($model->biolinks as $store) {
            if ($eligibility->allows($store)) {
                yield $urls->product(['back_half' => $store->back_half, 'domain_id' => $store->domain_id], $model->id);
            }
        }
    }

    protected function getModelUrl(Model $model): string
    {
        if ($model instanceof Biolink) {
            return app(CanonicalUrl::class)->storefront(['back_half' => $model->back_half, 'domain_id' => $model->domain_id]);
        }

        if ($model instanceof HcArticle) {
            return $this->publicUrl("hc/articles/{$model->id}/".(slugify($model->title) ?: 'article'));
        }

        if ($model instanceof HcCategory) {
            return $this->publicUrl("hc/categories/{$model->id}/".(slugify($model->name) ?: 'category'));
        }

        if ($model instanceof CustomPage) {
            return $this->publicUrl('pages/'.rawurlencode($model->slug ?: (string) $model->id));
        }

        return parent::getModelUrl($model);
    }

    protected function publicUrl(string $path): string
    {
        return app(CanonicalUrl::class)->platform($path);
    }

    protected function getStaticUrls(): array
    {
        $paths = ['', 'pricing', 'contact', 'blog'];

        if (app(HcArticlePolicy::class)->index(null)) {
            $paths[] = 'hc';
        }

        return $paths;
    }
}
