<?php

namespace Common\Blog;

use App\Core\Seo\CanonicalUrl;

class BlogArticleSeoImage
{
    public function resolve(?string $cover): string
    {
        $urls = app(CanonicalUrl::class);
        foreach ([$cover, settings('branding.social_image')] as $image) {
            $resolved = $this->absoluteImage($image);
            if ($resolved !== null) {
                return $resolved;
            }
        }

        return $urls->platform('blog-social-preview.png');
    }

    private function absoluteImage(?string $image): ?string
    {
        $urls = app(CanonicalUrl::class);
        $resolved = $urls->imageUrl($image);
        if ($resolved === null) {
            return null;
        }

        $scheme = parse_url($resolved, PHP_URL_SCHEME);
        if (in_array($scheme, ['http', 'https'], true)) {
            return $resolved;
        }
        if ($scheme === null && !str_starts_with($resolved, '//')) {
            return $urls->platform(ltrim($resolved, '/'));
        }

        return null;
    }
}
