<?php

namespace App\Core\Seo;

use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use App\HelpCenter\Policies\HcArticlePolicy;
use Illuminate\Support\Str;

class HelpCenterMetadata
{
    public function __construct(private CanonicalUrl $urls) {}

    public function landing(): ?string
    {
        if (!$this->canIndex()) {
            return null;
        }

        return $this->render('Help Center', 'Find guides and answers in the Help Center.', 'hc');
    }

    public function article(int $id): ?string
    {
        if (!$this->canIndex()) {
            return null;
        }

        $article = HcArticle::query()->visibleToAudience(forGuest: true)
            ->whereKey($id)->first(['articles.id', 'articles.title', 'articles.description']);

        if (!$article) {
            return null;
        }

        return $this->render(
            $article->title,
            $article->description,
            "hc/articles/{$article->id}/".(slugify($article->title) ?: 'article'),
            'article',
        );
    }

    public function category(int $id): ?string
    {
        if (!$this->canIndex()) {
            return null;
        }

        $category = HcCategory::query()->filterByVisibleToRole(forGuest: true)
            ->whereKey($id)->first(['categories.id', 'categories.name', 'categories.description']);

        if (!$category) {
            return null;
        }

        return $this->render(
            $category->name,
            $category->description,
            "hc/categories/{$category->id}/".(slugify($category->name) ?: 'category'),
        );
    }

    private function canIndex(): bool
    {
        return request('settingsPreview') !== 'true'
            && request()->header('X-Settings-Preview') !== 'true'
            && app(HcArticlePolicy::class)->index(null);
    }

    private function render(string $name, ?string $description, string $path, string $type = 'website'): string
    {
        $plain = trim(preg_replace('/\s+/', ' ', strip_tags($description ?? '')));

        return view('seo.partials.public-meta', [
            'title' => $name.' - '.settings('branding.site_name'),
            'description' => $plain !== '' ? Str::limit($plain, 160) : $name.' - Help Center',
            'canonical' => $this->urls->platform($path),
            'type' => $type,
            'image' => null,
        ])->render();
    }
}
