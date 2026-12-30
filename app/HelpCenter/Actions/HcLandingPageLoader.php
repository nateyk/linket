<?php

namespace App\HelpCenter\Actions;

use App\HelpCenter\Models\HcArticle;
use App\HelpCenter\Models\HcCategory;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class HcLandingPageLoader
{
    public static function landingOptions(): array
    {
        return [
            'categoryLimit' => min(50, max(1, (int) settings('hcLanding.children_per_category', 6))),
            'articleLimit' => min(50, max(1, (int) settings('hcLanding.articles_per_category', 5))),
            'rootCategoryLimit' => 10,
            'hideSingleRoot' => false,
            'loadArticles' => settings('hcLanding.content.variant', 'articleGrid') === 'categoryGrid',
        ];
    }

    public function loadData(array $options, bool $forGuest = false, ?Collection $categories = null): array
    {
        return [
            'categories' => $this->formatCategories(
                $categories ?? $this->categories($options, $forGuest),
                $options,
            ),
            'articles' => $this->loadLandingPageArticles($options, $forGuest),
            'loader' => 'hcLandingPage',
        ];
    }

    /**
     * The public discovery markup and API share the same bounded directory.
     * Root-only articles must not be duplicated from section placements.
     */
    public function categories(array $options, bool $forGuest = false): Collection
    {
        $categoryId = $options['categoryId'] ?? null;
        $tag = $options['tag'] ?? null;
        $articleLimit = (int) Arr::get($options, 'articleLimit', 5);
        $categoryLimit = (int) Arr::get($options, 'categoryLimit', 6);
        $visibleArticles = static fn ($query) => $query
            ->where('articles.draft', false)
            ->filterByVisibleToRole($forGuest)
            ->hasVisiblePlacement($forGuest);
        $rootArticles = static fn ($query) => $visibleArticles($query)->whereDoesntHave('sections');

        return HcCategory::query()
            ->rootOnly()
            ->when($categoryId, fn ($query) => $query->where('id', $categoryId))
            ->when($tag, fn ($query) => $query->whereRelation('tags', 'tags.name', $tag))
            ->orderByPosition()
            ->filterByVisibleToRole($forGuest)
            ->limit((int) Arr::get($options, 'rootCategoryLimit', 10))
            ->withCount(['articles' => $rootArticles])
            ->with([
                'articles' => static fn ($query) => $rootArticles($query)->limit($articleLimit),
                'sections' => static fn (HasMany $query) => $query
                    ->withCount(['articles' => static fn ($articles) => $articles->visibleToAudience($forGuest)])
                    ->filterByVisibleToRole($forGuest)
                    ->limit($categoryLimit)
                    ->with(['articles' => static fn ($query) => $visibleArticles($query)->limit($articleLimit)]),
            ])
            ->get();
    }

    private function formatCategories(Collection $categories, array $options)
    {
        $categoryId = $options['categoryId'] ?? null;
        // Preserve automatic single-root flattening for the livechat widget.
        $hideSingleRoot = Arr::get($options, 'hideSingleRoot', true) && $categories->count() === 1;

        return $categories->map(
            fn(HcCategory $category) => [
                'id' => $category->id,
                'name' => $category->name,
                'parent_id' => null,
                'articles_count' => $category->articles_count,
                'articles' => $category->articles->map(fn (HcArticle $article) => $this->formatArticle($article)),
                'image' => $category->image,
                'description' => $category->description,
                'hide_from_structure' =>
                    $category->hide_from_structure ||
                    $categoryId === $category->id ||
                    $hideSingleRoot,
                'sections' => $category->sections->map(
                    fn (HcCategory $section) => [
                        'id' => $section->id,
                        'name' => $section->name,
                        'image' => $section->image,
                        'parent_id' => $section->parent_id,
                        'description' => $section->description,
                        'is_section' => true,
                        'hide_from_structure' => $section->hide_from_structure,
                        'articles_count' => $section->articles_count,
                        'articles' => $section->articles->map(
                            fn (HcArticle $article) => $this->formatArticle($article),
                        ),
                    ],
                ),
            ],
        );
    }

    private function formatArticle(HcArticle $article): array
    {
        return [
            'id' => $article->id,
            'title' => $article->title,
            'slug' => $article->slug,
            'description' => $article->description,
        ];
    }

    protected function loadLandingPageArticles(array $options, bool $forGuest)
    {
        if (!Arr::get($options, 'loadArticles')) {
            return [];
        }

        return HcArticle::query()
            ->filterByVisibleToRole($forGuest)
            ->hasVisiblePlacement($forGuest)
            ->orderBy('views', 'desc')
            ->where('draft', false)
            ->limit(10)
            ->get([
                'id',
                'title',
                'description',
                DB::raw('SUBSTRING(body, 1, 200) as body'),
            ])
            ->loadPath()
            ->filter(fn(HcArticle $article) => $article->path->isNotEmpty())
            ->map(
                fn(HcArticle $article) => [
                    'id' => $article->id,
                    'title' => $article->title,
                    'path' => $article->path,
                    'body' => $article->description
                        ? $article->description
                        : Str::limit(strip_tags($article->body), 120),
                ],
            );
    }
}
