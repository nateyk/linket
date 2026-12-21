<?php

namespace Tests\Feature;

use App\Core\Seo\StorefrontCatalog;
use App\CreatorServices\Models\CreatorService;
use App\Stores\Models\Store;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Hash;
use Tests\Support\CreatorProfileFixtures;
use Tests\TestCase;

class StorefrontVisibilitySafetyTest extends TestCase
{
    use CreatorProfileFixtures;
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_protected_details_do_not_include_product_or_service_content_before_unlocking(): void
    {
        [, $store, $product, $service] = $this->catalog();
        $store->update(['password' => Hash::make('store-password')]);
        ActiveWorkspace::clearCache();

        foreach (['', '?_escaped_fragment_='] as $query) {
            $this->get("/{$store->back_half}/products/{$product->id}" . $query)
                ->assertOk()
                ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
                ->assertDontSee($product->title)
                ->assertDontSee('application/ld+json', false);
            $this->get(
                "/{$store->back_half}/services/{$service->slug}" . $query,
            )
                ->assertOk()
                ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
                ->assertDontSee($service->title)
                ->assertDontSee('application/ld+json', false);
        }
    }

    public function test_existing_password_validation_unlocks_only_the_matching_store(): void
    {
        [$owner, $store, $product, $service] = $this->catalog();
        $store->update(['password' => Hash::make('store-password')]);
        $other = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $store->workspace_id,
            'password' => Hash::make('other-password'),
        ]);
        ActiveWorkspace::clearCache();

        $this->withHeader('Referer', config('app.url'))
            ->postJson('/api/v1/links/check-password', [
                'linkeableType' => 'biolink',
                'linkeableId' => $store->id,
                'password' => 'wrong-password',
            ])
            ->assertUnprocessable();

        $this->get(
            "/{$store->back_half}/products/{$product->id}",
        )->assertDontSee($product->title);

        $this->postJson('/api/v1/links/check-password', [
            'linkeableType' => 'biolink',
            'linkeableId' => $store->id,
            'password' => 'store-password',
        ])->assertOk();

        $this->get("/{$store->back_half}/products/{$product->id}")
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee($product->title)
            ->assertDontSee('application/ld+json', false);
        $this->get("/{$store->back_half}/services/{$service->slug}")
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee($service->title)
            ->assertDontSee('application/ld+json', false);
        $this->getJson(
            "/api/v1/public/stores/{$store->id}/digital-products/{$product->id}",
        )
            ->assertOk()
            ->assertJsonPath('data.title', $product->title);
        $this->getJson(
            "/api/v1/public/stores/{$store->id}/services/{$service->slug}",
        )
            ->assertOk()
            ->assertJsonPath('data.title', $service->title);
        $this->get(
            "/{$other->back_half}/products/{$product->id}",
        )->assertNotFound();

        $store->update(['password' => Hash::make('changed-password')]);
        $this->get(
            "/{$store->back_half}/products/{$product->id}",
        )->assertDontSee($product->title);
    }

    public function test_protected_public_read_endpoints_require_an_unlocked_session(): void
    {
        [, $store, $product, $service] = $this->catalog();
        $store->update(['password' => Hash::make('store-password')]);
        ActiveWorkspace::clearCache();

        $this->withHeader('Referer', config('app.url'))
            ->getJson(
                "/api/v1/public/stores/{$store->id}/digital-products/{$product->id}",
            )
            ->assertForbidden();
        $this->getJson(
            "/api/v1/public/stores/{$store->id}/services/{$service->slug}",
        )->assertForbidden();
    }

    public function test_unlocked_public_reads_work_from_a_custom_domain(): void
    {
        [, $store, $product, $service] = $this->catalog();
        $store->update(['password' => Hash::make('store-password')]);
        ActiveWorkspace::clearCache();

        $this->withHeader('Referer', 'https://creator.example.test/store')
            ->postJson('/api/v1/links/check-password', [
                'linkeableType' => 'biolink',
                'linkeableId' => $store->id,
                'password' => 'store-password',
            ])
            ->assertOk();

        $this->getJson(
            "/api/v1/public/stores/{$store->id}/digital-products/{$product->id}",
        )
            ->assertOk()
            ->assertJsonPath('data.title', $product->title);
        $this->getJson(
            "/api/v1/public/stores/{$store->id}/services/{$service->slug}",
        )
            ->assertOk()
            ->assertJsonPath('data.title', $service->title);
    }

    public function test_public_details_and_legacy_product_alias_remain_available(): void
    {
        [, $store, $product, $service] = $this->catalog();
        ActiveWorkspace::clearCache();

        $this->get(
            "/{$store->back_half}/products/{$product->id}?_escaped_fragment_=",
        )
            ->assertOk()
            ->assertSee($product->title)
            ->assertSee('application/ld+json', false);
        $this->get(
            "/{$store->back_half}/services/{$service->slug}?_escaped_fragment_=",
        )
            ->assertOk()
            ->assertSee($service->title)
            ->assertSee('application/ld+json', false);
        $this->get("/{$store->back_half}/products/{$product->id}-old-title")
            ->assertMovedPermanently()
            ->assertRedirect(
                app(\App\Core\Seo\CanonicalUrl::class)->product(
                    ['back_half' => $store->back_half],
                    $product->id,
                ),
            );
    }

    public function test_unpublished_deleted_and_unrelated_content_is_not_available(): void
    {
        [$owner, $store, $product, $service] = $this->catalog();
        $other = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $store->workspace_id,
        ]);
        ActiveWorkspace::clearCache();

        $this->get(
            "/{$other->back_half}/products/{$product->id}",
        )->assertNotFound();
        $product->update(['status' => 'draft']);
        $service->update(['status' => 'draft']);
        $this->get(
            "/{$store->back_half}/products/{$product->id}",
        )->assertNotFound();
        $this->get(
            "/{$store->back_half}/services/{$service->slug}",
        )->assertNotFound();
        $product->delete();
        $this->get(
            "/{$store->back_half}/products/{$product->id}",
        )->assertNotFound();
    }

    public function test_banned_store_owner_cannot_access_details(): void
    {
        [$owner, $store, $product, $service] = $this->catalog();
        $owner->createBan(['permanent' => true, 'created_by_id' => $owner->id]);
        ActiveWorkspace::clearCache();

        $this->get(
            "/{$store->back_half}/products/{$product->id}",
        )->assertNotFound();
        $this->get(
            "/{$store->back_half}/services/{$service->slug}",
        )->assertNotFound();
    }

    public function test_search_catalog_uses_published_search_settings_without_hiding_customer_products(): void
    {
        [$owner, $store, $public] = $this->catalog();
        $workspace = \Common\Workspaces\Models\Workspace::findOrFail(
            $store->workspace_id,
        );
        $hidden = $this->createDigitalProduct($owner, $workspace, 'approved');
        $hidden->update(['type' => 'digital', 'seo_noindex' => true]);
        $draft = $this->createDigitalProduct($owner, $workspace, 'draft');
        $draft->update(['type' => 'digital']);
        $pending = $this->createDigitalProduct(
            $owner,
            $workspace,
            'pending_approval',
        );
        $pending->update(['type' => 'digital']);
        $store
            ->digitalProducts()
            ->attach([$hidden->id, $draft->id, $pending->id]);
        ActiveWorkspace::clearCache();

        $entries = app(StorefrontCatalog::class)->entries(
            Store::findOrFail($store->id),
            [
                'back_half' => $store->back_half,
                'domain_id' => 1,
                'domain' => ['host' => 'https://creator.example.test'],
            ],
        );
        $urls = array_column($entries, 'url');
        $base = "https://creator.example.test/{$store->back_half}/products/";
        $this->assertContains($base . $public->id, $urls);
        $this->assertNotContains($base . $hidden->id, $urls);
        $this->assertNotContains($base . $draft->id, $urls);
        $this->assertNotContains($base . $pending->id, $urls);

        $this->get("/{$store->back_half}/products/{$hidden->id}")
            ->assertOk()
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertSee($hidden->title);
        $this->get(
            "/{$store->back_half}/products/{$pending->id}",
        )->assertNotFound();
    }

    public function test_search_catalog_uses_approved_snapshots_during_review(): void
    {
        [$owner, $store] = $this->catalog();
        $workspace = \Common\Workspaces\Models\Workspace::findOrFail(
            $store->workspace_id,
        );
        $snapshot = $this->createDigitalProduct($owner, $workspace, 'approved');
        $snapshot->update([
            'type' => 'digital',
            'seo_noindex' => true,
            'review_requested_at' => now(),
            'pending_review_snapshot' => [
                'title' => 'Approved snapshot',
                'seo_noindex' => false,
            ],
        ]);
        $excludedSnapshot = $this->createDigitalProduct(
            $owner,
            $workspace,
            'approved',
        );
        $excludedSnapshot->update([
            'type' => 'digital',
            'seo_noindex' => false,
            'review_requested_at' => now(),
            'pending_review_snapshot' => [
                'title' => 'Excluded snapshot',
                'seo_noindex' => true,
            ],
        ]);
        $store
            ->digitalProducts()
            ->attach([$snapshot->id, $excludedSnapshot->id]);
        ActiveWorkspace::clearCache();

        $entries = app(StorefrontCatalog::class)->entries(
            Store::findOrFail($store->id),
            [
                'back_half' => $store->back_half,
                'domain_id' => 1,
                'domain' => ['host' => 'https://creator.example.test'],
            ],
        );
        $urls = array_column($entries, 'url');
        $base = "https://creator.example.test/{$store->back_half}/products/";
        $this->assertContains($base . $snapshot->id, $urls);
        $this->assertNotContains($base . $excludedSnapshot->id, $urls);
        $this->assertContains(
            'Approved snapshot',
            array_column($entries, 'name'),
        );
    }

    public function test_search_catalog_keeps_indexable_products_after_excluded_products(): void
    {
        [$owner, $store, $first] = $this->catalog();
        $workspace = \Common\Workspaces\Models\Workspace::findOrFail(
            $store->workspace_id,
        );
        $first->update(['seo_noindex' => true]);
        for ($i = 0; $i < 19; $i++) {
            $excluded = $this->createDigitalProduct(
                $owner,
                $workspace,
                'approved',
            );
            $excluded->update(['type' => 'digital', 'seo_noindex' => true]);
            $store->digitalProducts()->attach($excluded->id);
        }
        $last = $this->createDigitalProduct($owner, $workspace, 'approved');
        $last->update(['type' => 'digital']);
        $store->digitalProducts()->attach($last->id);
        ActiveWorkspace::clearCache();

        $entries = app(StorefrontCatalog::class)->entries(
            Store::findOrFail($store->id),
            [
                'back_half' => $store->back_half,
                'domain_id' => 1,
                'domain' => ['host' => 'https://creator.example.test'],
            ],
        );
        $this->assertContains(
            "https://creator.example.test/{$store->back_half}/products/{$last->id}",
            array_column($entries, 'url'),
        );
    }

    private function catalog(): array
    {
        $owner = $this->createUser();
        $workspace = $this->createWorkspace($owner);
        $store = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
        ]);
        $product = $this->createDigitalProduct($owner, $workspace, 'approved');
        $product->update(['type' => 'digital']);
        $store->digitalProducts()->attach($product->id);
        $service = CreatorService::query()->forceCreate([
            'store_id' => $store->id,
            'workspace_id' => $workspace->id,
            'user_id' => $owner->id,
            'title' =>
                'Published service ' . \Illuminate\Support\Str::random(8),
            'slug' => 'published-service',
            'status' => 'published',
        ]);

        return [$owner, $store, $product, $service];
    }
}
