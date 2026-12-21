<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Support\CreatorProfileFixtures;
use Tests\TestCase;

class ProductPendingSearchSnapshotTest extends TestCase
{
    use DatabaseTransactions, CreatorProfileFixtures;

    public function test_public_product_and_search_metadata_use_approved_title_and_description(): void
    {
        $owner = $this->createUser();
        $workspace = $this->createWorkspace($owner);
        $store = $this->createBiolink(['user_id' => $owner->id, 'workspace_id' => $workspace->id]);
        $product = $this->createDigitalProduct($owner, $workspace, 'approved');
        $product->update([
            'type' => 'digital',
            'title' => 'Pending title',
            'description' => 'Pending description',
            'seo_title' => 'Pending SEO title',
            'seo_description' => 'Pending SEO description',
            'review_requested_at' => now(),
            'pending_review_snapshot' => [
                'title' => 'Approved title',
                'description' => 'Approved description',
                'seo_title' => null,
                'seo_description' => null,
                'seo_noindex' => false,
            ],
        ]);
        $store->digitalProducts()->attach($product->id);

        $this->getJson("/api/v1/public/stores/{$store->id}/digital-products/{$product->id}")
            ->assertOk()
            ->assertJsonPath('data.title', 'Approved title')
            ->assertJsonPath('data.description', 'Approved description')
            ->assertJsonPath('data.seo_title', null);
        $this->get("/{$store->back_half}/products/{$product->id}?_escaped_fragment_=")
            ->assertOk()
            ->assertSee('Approved title')
            ->assertSee('Approved description')
            ->assertDontSee('Pending title')
            ->assertDontSee('Pending description');
    }
}
