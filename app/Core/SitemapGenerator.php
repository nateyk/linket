<?php

namespace App\Core;

use App\Core\Seo\CanonicalUrl;
use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use App\HelpCenter\Policies\HcArticlePolicy;
use Common\Admin\Sitemap\BaseSitemapGenerator;
use Common\Pages\CustomPage;
use Illuminate\Database\Eloquent\Model;

class SitemapGenerator extends BaseSitemapGenerator
{
    protected function getAppQueries(): array
    {
        if (!app(HcArticlePolicy::class)->index(null)) {
            return [];
        }

        return [
            // Sitemaps are public even when an admin triggers generation.
            HcArticle::query()->visibleToAudience(forGuest: true)->select(['id', 'title', 'updated_at']),
            HcCategory::query()->filterByVisibleToRole(forGuest: true)->select(['id', 'name', 'updated_at']),
        ];
    }

    protected function getModelUrl(Model $model): string
    {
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
