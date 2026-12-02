<?php

namespace Tests\Feature;

use App\Biolinks\Models\Biolink;
use App\Core\Seo\StorefrontSchema;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Support\CreatorProfileFixtures;
use Tests\TestCase;

class CreatorSearchSettingsTest extends TestCase
{
    use CreatorProfileFixtures;
    use DatabaseTransactions;

    public function testSearchOverridesAreOwnerOnlyAndSurviveOlderClients(): void
    {
        $owner = $this->createUser();
        $other = $this->createUser();
        $workspace = $this->createWorkspace($owner);
        $store = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
            'builder_mode' => Biolink::BUILDER_MODE_CREATOR_PROFILE,
            'profile_config' => [],
        ]);
        $url = "/api/v1/biolinks/{$store->id}/creator-profile";
        $base = [...$this->validProfilePayload(), 'featured_product_ids' => []];
        $image = $this->createLinkImage($owner, $workspace, 'share.jpg');
        $foreignImage = $this->createLinkImage($other, $workspace, 'foreign.jpg');
        $seo = ['seo_entity' => 'Organization', 'seo_title' => 'Lessons', 'seo_description' => 'Study guides', 'seo_image' => "/storage/link-images/{$image->file_name}", 'seo_noindex' => true];
        $this->withoutMiddleware();
        $this->actingAs($other)->putJson($url, ['seo_title' => 'Unauthorized title'] + $base)->assertForbidden();
        $this->assertSame([], $store->fresh()->profile_config);
        $this->actingAs($owner)->putJson($url, $seo + $base)->assertOk();
        $this->putJson($url, $base)->assertOk();
        $config = $store->fresh()->profile_config;
        foreach ($seo as $key => $value) {
            $this->assertSame($value, $config[$key]);
        }
        $meta = app(\App\Core\Seo\StorefrontMetadata::class)->resolve($store->fresh()->toArray());
        $this->assertSame('Lessons', $meta['title']);
        $this->assertSame('Study guides', $meta['description']);
        $this->assertStringEndsWith($seo['seo_image'], $meta['image']);
        $this->putJson($url, ['seo_image' => "/storage/link-images/{$foreignImage->file_name}"] + $base)
            ->assertJsonValidationErrors(['seo_image']);
        $this->putJson($url, ['seo_image' => 'javascript:bad', 'seo_title' => str_repeat('a', 81)] + $base)
            ->assertJsonValidationErrors(['seo_image', 'seo_title']);
        $this->putJson($url, ['seo_title' => null, 'seo_noindex' => false] + $base)->assertOk();
        $this->assertNull($store->fresh()->profile_config['seo_title']);
        $this->assertFalse($store->fresh()->profile_config['seo_noindex']);
    }

    public function test_schema_lists_only_public_products_and_escapes_identity(): void
    {
        $owner = $this->createUser();
        $workspace = $this->createWorkspace($owner);
        $store = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
            'builder_mode' => 'creator_profile',
            'profile_config' => ['seo_entity' => 'Organization', 'display_name' => 'Art </script> Studio'],
        ]);
        $product = $this->createDigitalProduct($owner, $workspace, 'approved');
        $draft = $this->createDigitalProduct($owner, $workspace, 'pending');
        $store->digitalProducts()->attach([$product->id, $draft->id]);
        $schema = app(StorefrontSchema::class)->build($store, $store->toArray());
        $html = view('seo.biolink-page.seo-tags', ['data' => $store->toArray(), 'storeSchema' => $schema])->render();
        $this->assertSame(1, preg_match('~<script type="application/ld\+json">(.*?)</script>~s', $html, $matches));
        $page = json_decode($matches[1], true, flags: JSON_THROW_ON_ERROR);
        $this->assertSame('ProfilePage', $page['@type']);
        $this->assertSame('Organization', $page['mainEntity']['@type']);
        $this->assertSame('Art </script> Studio', $page['mainEntity']['name']);
        $this->assertCount(1, $page['mentions']['itemListElement']);
        $this->assertSame($product->title, $page['mentions']['itemListElement'][0]['name']);
    }
}
