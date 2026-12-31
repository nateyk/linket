<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\Support\InteractsWithStorefrontAliases;
use Tests\TestCase;

class StorefrontUrlAliasVisibilityTest extends TestCase
{
    use DatabaseTransactions, InteractsWithStorefrontAliases;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedAliasFreePlan();
    }

    public function testAliasRedirectsUntilExactlyThirtyDaysWithoutExtendingOnNoOp(): void
    {
        $creator = $this->creator();
        $store = $this->store($creator, $creator->workspaces()->first()->id);
        $oldSlug = $store->back_half;
        $newSlug = Str::lower(Str::random(8));
        $this->travelTo(now()->startOfSecond());
        $this->asCreator($creator)->putJson("/api/v1/stores/{$store->id}", ['back_half' => $newSlug])->assertOk();
        $expiry = now()->addDays(30);
        $this->assertDatabaseHas('storefront_url_aliases', [
            'store_id' => $store->id, 'domain_id' => 0, 'back_half' => $oldSlug,
            'expires_at' => $expiry->toDateTimeString(),
        ]);
        $this->withoutVite();
        $destination = app(\App\Core\Seo\CanonicalUrl::class)->storefront(['back_half' => $newSlug]);
        $this->get("/{$oldSlug}?utm_source=launch&tx_ref=private&redirect=https://example.test")
            ->assertStatus(302)
            ->assertRedirect($destination.'?utm_source=launch')
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->call('HEAD', "/{$oldSlug}")->assertStatus(302)->assertRedirect($destination);
        $this->travel(29)->days();
        $this->putJson("/api/v1/biolinks/{$store->id}", ['name' => 'QA renamed display', 'back_half' => $newSlug])->assertOk();
        $this->get("/{$oldSlug}")->assertStatus(302)->assertRedirect($destination);
        $this->assertDatabaseHas('storefront_url_aliases', [
            'store_id' => $store->id, 'back_half' => $oldSlug,
            'expires_at' => $expiry->toDateTimeString(),
        ]);
        $this->travel(1)->days();
        $this->get("/{$oldSlug}")->assertNotFound();
        $this->travelBack();
    }

    public function testAliasPublicDetailRoutesRespectVisibilityAndNeverRedirectPrivateOrders(): void
    {
        $owner = $this->creator();
        $store = $this->store($owner, $owner->workspaces()->first()->id);
        $oldSlug = $store->back_half;
        $newSlug = Str::lower(Str::random(8));
        $this->asCreator($owner)->putJson("/api/v1/stores/{$store->id}", ['back_half' => $newSlug])->assertOk();

        $product = \App\Storefront\Models\DigitalProduct::query()->create([
            'workspace_id' => $store->workspace_id,
            'user_id' => $owner->id,
            'title' => 'QA Course',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'status' => 'approved',
            'approved_at' => now(),
            'type' => 'course',
        ]);
        \App\Courses\Models\Course::query()->create([
            'digital_product_id' => $product->id, 'published_at' => now(),
        ]);
        $product->biolinks()->attach($store->id);
        $service = \App\CreatorServices\Models\CreatorService::query()->create([
            'store_id' => $store->id, 'workspace_id' => $store->workspace_id,
            'user_id' => $owner->id, 'title' => 'QA service', 'slug' => 'qa-service',
            'status' => 'published', 'currency' => 'ETB',
        ]);

        $this->withoutVite();
        $canonical = app(\App\Core\Seo\CanonicalUrl::class)->storefront(['back_half' => $newSlug]);
        $this->get("/{$oldSlug}/products/{$product->id}")
            ->assertStatus(302)->assertRedirect($canonical."/products/{$product->id}");
        $this->get("/{$oldSlug}/products/{$product->id}-old-title")
            ->assertStatus(302)->assertRedirect($canonical."/products/{$product->id}");
        $this->get("/{$oldSlug}/services/{$service->slug}")
            ->assertStatus(302)->assertRedirect($canonical."/services/{$service->slug}");
        $this->get("/{$oldSlug}/services")->assertStatus(302)->assertRedirect($canonical.'?section=services');
        $this->get("/{$oldSlug}/products/{$product->id}/orders/fake-order/success?tx_ref=private")->assertNotFound();
        $this->get("/{$oldSlug}/arbitrary/private")->assertNotFound();

        $product->update(['status' => 'draft']);
        $service->update(['status' => 'draft']);
        $this->get("/{$oldSlug}/products/{$product->id}")->assertNotFound();
        $this->get("/{$oldSlug}/services/{$service->slug}")->assertNotFound();
        $store->update(['password' => 'protected']);
        $this->get("/{$oldSlug}")->assertNotFound();
        $store->update(['password' => null, 'expires_at' => now()->subDay()]);
        $this->get("/{$oldSlug}")->assertNotFound();
        $store->delete();
        $this->get("/{$oldSlug}")->assertNotFound();
    }

}
