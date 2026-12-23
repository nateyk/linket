<?php

namespace Common\Blog;

class BlogArticleCallToAction
{
    private const FEATURES = [
        'digital-download-file-checklist' => ['/features/downloads', 'Explore digital downloads', 'የዲጂታል ማውረዶችን ይመልከቱ'],
        'online-course-lesson-planning' => ['/features/courses', 'Explore online courses', 'የኦንላይን ኮርሶችን ይመልከቱ'],
        'linket-chapa-order-status' => ['/features/creator-payments', 'Explore creator payments', 'የክፍያ መረጃን ይመልከቱ'],
        'link-in-bio-storefront-mobile-checklist' => ['/features/storefront-builder', 'Explore storefronts', 'የሽያጭ ገጾችን ይመልከቱ'],
        'ebook-pricing-worksheet-ethiopia' => ['/features/downloads', 'Explore digital downloads', 'የዲጂታል ማውረዶችን ይመልከቱ'],
    ];

    public static function forArticle(string $slug, string $language): array
    {
        $key = preg_replace('/-am$/', '', $slug);
        [$path, $english, $amharic] = self::FEATURES[$key] ?? ['/pricing', 'View pricing', 'የዋጋ እቅዶችን ይመልከቱ'];

        return ['path' => $path, 'label' => $language === 'am' ? $amharic : $english];
    }
}
