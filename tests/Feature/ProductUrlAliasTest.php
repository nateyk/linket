<?php

namespace Tests\Feature;

use App\Core\Seo\CanonicalUrl;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\Support\CreatorProfileFixtures;
use Tests\TestCase;

class ProductUrlAliasTest extends TestCase
{
    use CreatorProfileFixtures;
    use DatabaseTransactions;

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_descriptive_aliases_redirect_to_the_stable_numeric_url_after_rename(): void
    {
        [$store, $first, $second] = $this->catalog();
        $first->update(['title' => 'Renamed guide']);

        foreach ([$first, $second] as $product) {
            $path = "/{$store->back_half}/products/{$product->id}";
            $canonical = app(CanonicalUrl::class)->product($store->toArray(), $product->id);
            $response = $this->get($path.'-original-guide?utm_source=example');
            $response->assertStatus(301)->assertRedirect($canonical);
            $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
            $this->get($path.'?_escaped_fragment_=')->assertOk();
        }
    }

    public function test_alias_does_not_expose_draft_unattached_or_password_protected_products(): void
    {
        [$store, $first, $second] = $this->catalog();
        $first->update(['status' => 'draft']);
        $store->digitalProducts()->detach($second->id);

        foreach ([$first, $second] as $product) {
            $this->get("/{$store->back_half}/products/{$product->id}-original-guide")->assertNotFound();
        }

        $first->update(['status' => 'approved']);
        $store->update(['password' => 'protected']);
        $this->get("/{$store->back_half}/products/{$first->id}-original-guide")->assertNotFound();
    }

    private function catalog(): array
    {
        $owner = $this->createUser();
        $workspace = $this->createWorkspace($owner);
        $store = $this->createBiolink([
            'user_id' => $owner->id,
            'workspace_id' => $workspace->id,
        ]);
        $first = $this->createDigitalProduct($owner, $workspace, 'approved');
        $second = $this->createDigitalProduct($owner, $workspace, 'approved');

        foreach ([$first, $second] as $product) {
            $product->update(['title' => 'Original guide', 'type' => 'digital', 'approved_at' => now()]);
            $store->digitalProducts()->attach($product->id);
        }

        ActiveWorkspace::clearCache();

        return [$store, $first, $second];
    }
}
