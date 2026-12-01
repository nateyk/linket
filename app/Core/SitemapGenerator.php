<?php

namespace App\Core;

use App\Biolinks\Models\Biolink;
use App\Core\Seo\CanonicalUrl;
use App\Core\Seo\StorefrontSitemapEligibility;
use App\CreatorServices\Models\CreatorService;
use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use App\HelpCenter\Policies\HcArticlePolicy;
use App\Storefront\Models\DigitalProduct;
use Common\Admin\Sitemap\BaseSitemapGenerator;
use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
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

        $queries[] = CreatorService::query()->published()
            ->whereIn('store_id', app(StorefrontSitemapEligibility::class)->query()->select('id'))
            ->with(['store.user.roles', 'store.user.subscriptions', 'store.user.bans', 'store.rules']);
        $queries[] = BlogArticle::query()->published()->where('slug', '!=', 'categories')->select(['id', 'slug', 'updated_at']);
        $queries[] = BlogCategory::query()->whereHas('articles', fn ($query) => $query->published()->where('slug', '!=', 'categories'))->select(['id', 'slug', 'updated_at']);

        return $queries;
    }

    protected function isModelEligible(Model $model): bool
    {
        $eligibility = app(StorefrontSitemapEligibility::class);

        return match (true) {
            $model instanceof Biolink => $eligibility->allows($model),
            $model instanceof CreatorService => $model->store !== null && $eligibility->allows($model->store),
            default => true,
        };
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

        if ($model instanceof CreatorService) {
            return app(CanonicalUrl::class)->service([
                'back_half' => $model->store->back_half,
                'domain_id' => $model->store->domain_id,
            ], $model->slug);
        }

        if ($model instanceof BlogArticle) {
            return $this->publicUrl('blog/'.rawurlencode($model->slug));
        }

        if ($model instanceof BlogCategory) {
            return $this->publicUrl('blog/categories/'.rawurlencode($model->slug));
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

    protected function getModelUpdatedAt(Model $model): ?string
    {
        // Blog page views update timestamps, and category content can change
        // independently of the category row. Omit misleading lastmod values.
        if ($model instanceof BlogArticle || $model instanceof BlogCategory) {
            return null;
        }

        return parent::getModelUpdatedAt($model);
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
