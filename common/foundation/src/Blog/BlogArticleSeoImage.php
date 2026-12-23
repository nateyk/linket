<?php

namespace Common\Blog;

use App\Core\Seo\CanonicalUrl;

class BlogArticleSeoImage
{
    public function resolve(?string $cover): string
    {
        $urls = app(CanonicalUrl::class);
        foreach ([$cover, settings('branding.social_image')] as $image) {
            if (!is_string($image) || trim($image) === '') {
                continue;
            }

            $resolved = $urls->imageUrl($image);
            if ($resolved === null) {
                continue;
            }
            if (str_starts_with($resolved, 'https://') || str_starts_with($resolved, 'http://')) {
                return $resolved;
            }
            if (parse_url($resolved, PHP_URL_SCHEME) === null && !str_starts_with($resolved, '//')) {
                return $urls->platform(ltrim($resolved, '/'));
            }
        }

        return $urls->platform('blog-social-preview.png');
    }
}
