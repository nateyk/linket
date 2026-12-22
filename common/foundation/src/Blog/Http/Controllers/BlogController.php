<?php

namespace Common\Blog\Http\Controllers;

use Common\Blog\Http\Resources\BlogArticleResource;
use Common\Blog\Http\Resources\BlogCategoryResource;
use Common\Blog\Models\BlogArticle;
use Common\Blog\Models\BlogCategory;
use Common\Core\BaseController;
use Illuminate\Http\Request;

class BlogController extends BaseController
{
    public function index(Request $request)
    {
        $search = $request->input('search');
        $search = is_string($search) && trim($search) !== '' ? $search : null;

        $articles = BlogArticle::query()
            ->published()
            ->with('category')
            ->when($search !== null, function ($query) use ($search) {
                $term = '%'.$search.'%';
                $query->where(function ($q) use ($term) {
                    $q->where('title', 'like', $term)
                      ->orWhere('slug', 'like', $term)
                      ->orWhere('excerpt', 'like', $term);
                });
            })
            ->latest('published_at')
            ->orderByDesc('id')
            ->paginate(20);

        abort_if($articles->currentPage() > $articles->lastPage(), 404);

        $pagination = $this->pagination($articles);
        $resource = BlogArticleResource::collection($articles);

        if (isApiRequest()) {
            return response()->json([
                'data' => $resource->resolve(),
                'pagination' => $pagination,
                'seoTags' => view('seo.blog-index.seo-tags', compact('pagination', 'search'))->render(),
            ]);
        }

        return $this->clientSideOrPrerenderedResponse([
            'pageName' => 'blog-index',
            'loader' => 'blogIndex',
            'data' => [
                'articles' => $resource,
                'pagination' => $pagination,
                'search' => $search,
            ],
        ]);
    }

    public function category(string $slug)
    {
        $category = BlogCategory::where('slug', $slug)->firstOrFail();
        $category->increment('views');

        $articles = BlogArticle::query()
            ->published()
            ->where('blog_category_id', $category->id)
            ->with('category')
            ->latest('published_at')
            ->orderByDesc('id')
            ->paginate(20);

        abort_if($articles->currentPage() > $articles->lastPage(), 404);

        $pagination = $this->pagination($articles);
        $articlesResource = BlogArticleResource::collection($articles);
        $categoryResource = new BlogCategoryResource($category);

        if (isApiRequest()) {
            return response()->json([
                'category' => $categoryResource->resolve(),
                'articles' => $articlesResource->resolve(),
                'pagination' => $pagination,
                'seoTags' => view('seo.blog-category.seo-tags', [
                    'category' => $categoryResource->resolve(),
                    'pagination' => $pagination,
                ])->render(),
            ]);
        }

        return $this->clientSideOrPrerenderedResponse([
            'pageName' => 'blog-category',
            'loader' => 'blogCategory',
            'data' => [
                'category' => new BlogCategoryResource($category),
                'articles' => BlogArticleResource::collection($articles),
                'pagination' => $pagination,
            ],
        ]);
    }

    public function article(string $slug)
    {
        $article = BlogArticle::query()
            ->published()
            ->where('slug', $slug)
            ->with(['category', 'author', 'translations' => fn ($query) => $query->published()])
            ->firstOrFail();

        $article->increment('views');

        $related = BlogArticle::query()
            ->published()
            ->where('blog_category_id', $article->blog_category_id)
            ->where('language', $article->language)
            ->where('id', '!=', $article->id)
            ->when($article->translation_key, fn ($query, $key) => $query->where(
                fn ($query) => $query->where('translation_key', '!=', $key)->orWhereNull('translation_key'),
            ))
            ->with('category')
            ->latest('published_at')
            ->orderByDesc('id')
            ->limit(5)
            ->get();

        $articleResource = new BlogArticleResource($article);
        $relatedResource = BlogArticleResource::collection($related);

        if (isApiRequest()) {
            return response()->json([
                'article' => $articleResource->resolve(),
                'relatedArticles' => BlogArticleResource::collection($related)->resolve(),
                'seoTags' => view('seo.blog-article.seo-tags', [
                    'article' => $articleResource->resolve(),
                ])->render(),
            ]);
        }

        return $this->clientSideOrPrerenderedResponse([
            'pageName' => 'blog-article',
            'loader' => 'blogArticle',
            'data' => [
                'article' => $articleResource,
                'relatedArticles' => $relatedResource,
            ],
        ]);
    }

    private function pagination(\Illuminate\Pagination\LengthAwarePaginator $articles): array
    {
        return [
            'current_page' => $articles->currentPage(),
            'last_page' => $articles->lastPage(),
            'per_page' => $articles->perPage(),
            'total' => $articles->total(),
        ];
    }
}
