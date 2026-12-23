<?php

namespace Common\Blog;

use Common\Blog\Actions\SanitizeBlogHtml;

class BlogArticlePresentation
{
    public function prepare(string $body, string $language, string $url = ''): array
    {
        $html = app(SanitizeBlogHtml::class)->execute($body);
        $wordCount = BlogTextMetrics::wordCount($html);
        $headings = [];
        $html = preg_replace_callback('~<h([23])\b[^>]*>(.*?)</h\1>~is', function (array $match) use (&$headings, $language, $url): string {
            $text = trim(html_entity_decode(strip_tags($match[2]), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
            if ($text === '') {
                return $match[0];
            }

            $id = 'section-'.(count($headings) + 1);
            $headings[] = ['id' => $id, 'text' => $text, 'level' => (int) $match[1]];
            $label = $language === 'am' ? "ወደ {$text} ክፍል አገናኝ" : "Link to {$text}";

            return "<h{$match[1]} id=\"{$id}\">{$match[2]} <a class=\"blog-heading-anchor\" href=\"".e($url.'#'.$id)."\" aria-label=\"".e($label)."\">#</a></h{$match[1]}>";
        }, $html) ?? $html;

        return [
            'html' => $html,
            'headings' => $headings,
            'minutes' => max(1, (int) ceil($wordCount / 200)),
            'showContents' => count($headings) >= 3 && $wordCount >= 200,
        ];
    }
}
