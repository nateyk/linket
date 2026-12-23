<?php

namespace App\Core\Seo;

use Common\Blog\Actions\SanitizeBlogHtml;
use Common\Pages\CustomPage;
use Illuminate\Contracts\View\View;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

final class CreatorFeatureController
{
    public function __invoke(Request $request, CanonicalUrl $urls, string $feature): View
    {
        $host = (string) parse_url($urls->platform(), PHP_URL_HOST);
        abort_unless(strcasecmp($request->getHost(), $host) === 0, 404);

        $page = config('feature-pages')[$feature] ?? null;
        abort_unless($page, 404);

        $editorPage = CustomPage::query()
            ->where('type', CustomPage::FEATURE_TYPE)
            ->where('slug', CustomPage::FEATURE_SLUG_PREFIX.$feature)
            ->first(['title', 'body']);

        $title = $editorPage?->title ?: $page['title'];
        $body = app(SanitizeBlogHtml::class)->execute($editorPage?->body);
        $body = $urls->resolveImageUrlsInHtml($body);
        $description = $page['description'];
        if (preg_match('~^\s*<p(?:\s[^>]*)?>(.*?)</p>\s*~is', $body, $intro)) {
            $description = trim(html_entity_decode(strip_tags($intro[1]), ENT_QUOTES | ENT_HTML5, 'UTF-8')) ?: $description;
            $body = substr($body, strlen($intro[0]));
        }
        $canonical = $urls->platform('features/'.$feature);
        $links = collect(config('feature-page-links'))->collapse()->keyBy('slug');

        return view('seo.creator-feature', [
            'title' => $title,
            'description' => $description,
            'page' => $page,
            'body' => $body,
            'urls' => $urls,
            'related' => $links->only($page['related'])->values(),
            'guideLanguage' => 'en',
            'alternateLanguages' => isset(config('creator-guides-am')[$feature]) ? [
                'en' => $canonical,
                'am' => $urls->platform('am/features/'.$feature),
            ] : [],
            'pageMeta' => [
                'title' => ($title === $page['title'] ? ($page['seo_title'] ?? $title) : $title).' | Linket',
                'description' => Str::limit(Str::squish(
                    $title === $page['title'] ? $page['description'] : $description
                ), 155),
                'canonical' => $canonical,
                'image' => settings('branding.social_image')
                    ? asset(settings('branding.social_image')) : $urls->platform('images/linket-share.png'),
            ],
        ]);
    }
}
