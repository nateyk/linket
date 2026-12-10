<?php

namespace App\Core\Seo;

use Common\Files\PublicMediaUrl;
use Illuminate\Support\Str;

final class StorefrontMetadata
{
    public function __construct(private CanonicalUrl $urls) {}

    public static function hiddenFromSearch(\App\Stores\Models\Store $store): bool
    {
        return $store->isCreatorProfile() && (bool) ($store->profile_config['seo_noindex'] ?? false);
    }

    public function resolve(array $store): array
    {
        $profile = ($store['builder_mode'] ?? '') === 'creator_profile'
            ? ($store['profile_config'] ?? []) : [];
        $brand = settings('branding.site_name') ?: 'Linket';
        $title = $this->firstText($profile['display_name'] ?? null, $store['name'] ?? null)
            ?? $store['back_half'];
        $description = $this->firstText(
            $profile['bio'] ?? null,
            $profile['profile_title'] ?? null,
            $store['description'] ?? null,
        ) ?? $title.' - '.$brand;

        return [
            'heading' => $title,
            'summary' => $description,
            'title' => $this->firstText($profile['seo_title'] ?? null) ?? $title,
            'description' => $this->firstText($profile['seo_description'] ?? null) ?? $description,
            'canonical' => $this->urls->storefront($store),
            'image' => $this->image($profile['seo_image'] ?? null)
                ?? $this->image($store['image'] ?? null)
                ?? $this->image($profile['cover_url'] ?? null)
                ?? $this->urls->platform('images/linket-share.png'),
        ];
    }

    private function firstText(mixed ...$values): ?string
    {
        foreach ($values as $value) {
            if (is_string($value) && Str::squish($value) !== '') {
                return Str::squish($value);
            }
        }

        return null;
    }

    public function image(mixed $value): ?string
    {
        $url = PublicMediaUrl::normalize(is_string($value) ? $value : null);
        if (!$url || preg_match('~[\x00-\x20\x5c]|(?:^|/)\.\.(?:/|$)~', rawurldecode($url))) {
            return null;
        }

        if (str_starts_with($url, '/storage/')) {
            return $this->urls->platform($url);
        }

        $resolved = $this->urls->imageUrl($url);
        if ($resolved !== null && $resolved !== $url) {
            return $resolved;
        }

        if (str_starts_with($url, '//')) {
            $url = 'https:'.$url;
        }

        return filter_var($url, FILTER_VALIDATE_URL)
            && strtolower((string) parse_url($url, PHP_URL_SCHEME)) === 'https'
            && parse_url($url, PHP_URL_USER) === null
            ? $url : null;
    }
}
