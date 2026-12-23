<?php

namespace Common\Blog;

class BlogTextMetrics
{
    public static function wordCount(string $html): int
    {
        $separated = preg_replace('/<[^>]*>/', ' ', $html) ?? $html;
        $text = html_entity_decode($separated, ENT_QUOTES | ENT_HTML5, 'UTF-8');
        $words = preg_split('/[\s\x{1361}]+/u', trim($text), flags: PREG_SPLIT_NO_EMPTY);

        return count($words ?: []);
    }

    public static function readingMinutes(string $html): int
    {
        return max(1, (int) ceil(self::wordCount($html) / 200));
    }
}
