<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use App\Core\Seo\ProductMetadata;
use Common\Files\FileEntry;
use Tests\TestCase;

class ProductMetadataTest extends TestCase
{
    public function test_course_metadata_uses_public_identity_and_never_includes_lesson_data(): void
    {
        $data = $this->data();
        $data['product'] = [
            ...$data['product'],
            'type' => 'course',
            'description' => '<p>Study &amp; learn</p>',
            'learning_outcomes' => ['Outcome'],
            'lessons' => ['PRIVATE LESSON'],
            'can_buy' => true,
            'price_cents' => 1250,
            'currency' => 'ETB',
        ];

        $html = view('seo.digital-product.seo-tags', compact('data'))->render();
        $this->assertStringContainsString('<title>Digital guide - Mela &amp; Co</title>', $html);
        $this->assertStringContainsString('content="Study &amp; learn"', $html);
        $this->assertStringNotContainsString('PRIVATE LESSON', $html);
        $this->assertStringNotContainsString('SEO title override', $html);
        $this->assertSame(1, preg_match('~<script type="application/ld\+json">(.*?)</script>~s', $html, $matches));
        $schema = json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame('Course', $schema['@type']);
        $this->assertSame('Organization', $schema['provider']['@type']);
        $this->assertSame('Mela & Co', $schema['provider']['name']);
        $this->assertSame('https://creator.example.test/mela/products/42', $schema['url']);
        $this->assertSame('12.50', $schema['offers']['price']);
        $this->assertArrayNotHasKey('image', $schema);
    }

    public function test_image_priority_and_safe_schema_image(): void
    {
        $data = $this->data();
        $resolver = app(ProductMetadata::class);
        $urls = app(CanonicalUrl::class);
        $cover = $urls->platform('storage/link-images/product.png');

        $meta = $resolver->resolve($data, '/storage/link-images/product.png');
        $this->assertSame($cover, $meta['image']);
        $this->assertSame($cover, $meta['schema']['image']);
        $this->assertFalse($meta['brandFallback']);

        $meta = $resolver->resolve($data, 'javascript:bad');
        $this->assertSame('https://cdn.example.test/share.png', $meta['image']);
        $this->assertArrayNotHasKey('image', $meta['schema']);

        unset($data['biolink']['profile_config']['seo_image']);
        $this->assertSame($urls->platform('storage/link-images/store.png'), $resolver->resolve($data)['image']);

        unset($data['biolink']['profile_config']['cover_url']);
        $html = view('seo.digital-product.seo-tags', compact('data'))->render();
        $fallback = $urls->platform('images/linket-share.png');
        $this->assertStringContainsString('property="og:image" content="'.$fallback.'"', $html);
        $this->assertStringContainsString('name="twitter:image" content="'.$fallback.'"', $html);
        $this->assertStringContainsString('property="og:image:width" content="1200"', $html);
        $this->assertStringContainsString('property="og:image:height" content="630"', $html);
        $this->assertStringContainsString('name="twitter:card" content="summary_large_image"', $html);
    }

    public function test_only_public_unprotected_image_covers_are_eligible(): void
    {
        $resolver = app(ProductMetadata::class);
        $attributes = [
            'public' => true,
            'type' => 'image',
            'upload_type' => 'linkImages',
            'mime' => 'image/png',
            'url' => 'https://cdn.example.test/cover.png',
        ];

        $this->assertNull($resolver->publicCover(null));
        $this->assertSame($attributes['url'], $resolver->publicCover((new FileEntry())->forceFill($attributes)));

        foreach ([
            ['public' => false],
            ['password' => 'protected'],
            ['type' => 'file'],
            ['upload_type' => 'digitalProductFiles'],
            ['mime' => 'application/pdf'],
            ['url' => 'javascript:bad'],
        ] as $override) {
            $this->assertNull($resolver->publicCover((new FileEntry())->forceFill([...$attributes, ...$override])));
        }
    }

    public function test_unspecified_identity_does_not_guess_creator_type(): void
    {
        $data = $this->data();
        unset($data['biolink']['profile_config']['seo_entity']);
        $data['product']['type'] = 'course';
        $schema = app(ProductMetadata::class)->resolve($data)['schema'];
        $this->assertArrayNotHasKey('provider', $schema);
        $this->assertArrayNotHasKey('offers', $schema);

        $data['biolink']['builder_mode'] = 'legacy';
        $data['biolink']['profile_config']['seo_entity'] = 'Person';
        $meta = app(ProductMetadata::class)->resolve($data);
        $this->assertSame('Digital guide - Internal label', $meta['title']);
        $this->assertArrayNotHasKey('provider', $meta['schema']);
    }

    private function data(): array
    {
        return [
            'biolink' => [
                'name' => 'Internal label',
                'back_half' => 'mela',
                'domain_id' => 8,
                'domain' => ['id' => 8, 'host' => 'https://creator.example.test'],
                'builder_mode' => 'creator_profile',
                'profile_config' => [
                    'display_name' => 'Mela & Co',
                    'seo_title' => 'SEO title override',
                    'seo_entity' => 'Organization',
                    'seo_image' => 'https://cdn.example.test/share.png',
                    'cover_url' => '/storage/link-images/store.png',
                ],
            ],
            'product' => ['id' => 42, 'title' => 'Digital guide'],
        ];
    }
}
