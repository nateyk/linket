<?php

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\StorefrontBenefits;
use App\Stores\Models\Store;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Common\Database\Seeders\RolesTableSeeder;
use Common\Permissions\Models\Permission;
use Common\Roles\Models\Role;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class StorefrontEntitlementParityTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RolesTableSeeder::class);
        settings()->save(['billing.enable' => true]);

        if (!Product::where('is_default', true)->exists()) {
            $free = Product::where('free', true)->first()
                ?? Product::create([
                    'name' => 'Free',
                    'uuid' => Str::uuid(),
                    'free' => true,
                ]);
            $free->update(['is_default' => true]);
        }
    }

    public function testFreeSlugChangeIsSharedBetweenCanonicalAndLegacyRoutes(): void
    {
        $creator = $this->creator();
        $this->legacyFreePlan($creator);
        $store = $this->store($creator, $creator->workspaces()->first()->id);
        $this->asCreator($creator);
        $this->travelTo(now()->startOfSecond());
        $this->getJson("/api/v1/stores/{$store->id}")
            ->assertOk()
            ->assertJsonPath('data.slug_edit_policy.allowed', true)
            ->assertJsonPath('data.slug_edit_policy.free', true)
            ->assertJsonPath('data.slug_edit_policy.next_change_at', null);

        settings()->save(['links.back_half_min' => 3]);
        $this->putJson("/api/v1/stores/{$store->id}", ['back_half' => 'abc'])
            ->assertUnprocessable();
        $this->assertNull($store->fresh()->back_half_changed_at);

        $oldSlug = $store->back_half;
        $first = Str::lower(Str::random(8));
        $second = Str::lower(Str::random(8));
        $this->putJson("/api/v1/stores/{$store->id}", ['back_half' => $first])
            ->assertOk()
            ->assertJsonPath('data.back_half', $first);
        $changedAt = $store->fresh()->back_half_changed_at;
        $this->assertNotNull($changedAt);
        $this->assertDatabaseHas('storefront_url_aliases', [
            'store_id' => $store->id, 'domain_id' => 0, 'back_half' => $oldSlug,
        ]);
        $this->withoutVite();
        $destination = app(\App\Core\Seo\CanonicalUrl::class)->storefront(['back_half' => $first]);
        $this->get("/{$oldSlug}?utm_source=launch&tx_ref=private&redirect=https://example.test")
            ->assertStatus(302)
            ->assertRedirect($destination.'?utm_source=launch')
            ->assertHeader('X-Robots-Tag', 'noindex, nofollow');
        $this->call('HEAD', "/{$oldSlug}")->assertRedirect($destination);
        $this->getJson("/api/v1/stores/{$store->id}")
            ->assertOk()
            ->assertJsonPath('data.slug_edit_policy.allowed', false);
        $this->putJson("/api/v1/biolinks/{$store->id}", ['back_half' => $second])
            ->assertUnprocessable();
        $this->travel(29)->days();
        $this->putJson("/api/v1/biolinks/{$store->id}", [
            'name' => 'Renamed display title',
            'back_half' => $first,
        ])->assertOk()->assertJsonPath('data.back_half', $first);
        $this->assertTrue($changedAt->equalTo($store->fresh()->back_half_changed_at));
        $this->get("/{$oldSlug}")->assertStatus(302)->assertRedirect($destination);
        $this->assertTrue($changedAt->copy()->addDays(30)->equalTo(\Illuminate\Support\Carbon::parse(\DB::table('storefront_url_aliases')->where('back_half', $oldSlug)->where('domain_id', 0)->value('expires_at'))));
        $this->putJson("/api/v1/stores/{$store->id}", ['back_half' => $second])
            ->assertUnprocessable();
        $this->travel(1)->days();
        $this->get("/{$oldSlug}")->assertNotFound();
        $this->putJson("/api/v1/biolinks/{$store->id}", ['back_half' => $second])
            ->assertOk()
            ->assertJsonPath('data.back_half', $second);
        $this->assertTrue($changedAt->copy()->addDays(30)->equalTo($store->fresh()->back_half_changed_at));
        $this->travelBack();
    }

    public function testAliasBlocksAllPublicNamespaceWritersUntilExactExpiry(): void
    {
        $owner = $this->creator();
        $other = $this->creator();
        $this->legacyFreePlan($owner);
        $store = $this->store($owner, $owner->workspaces()->first()->id);
        $otherStore = $this->store($other, $other->workspaces()->first()->id);
        $oldSlug = $store->back_half;
        $this->travelTo(now()->startOfSecond());
        $target = Str::lower(Str::random(8));
        $this->asCreator($owner)->putJson("/api/v1/stores/{$store->id}", ['back_half' => $target])->assertOk();

        $permission = Permission::query()->firstOrCreate(['name' => 'links.create']);
        $other->permissions()->syncWithoutDetaching([
            $permission->id => ['restrictions' => json_encode([['name' => 'back_half', 'value' => true]])],
        ]);
        $this->asCreator($other);
        foreach (['stores', 'biolinks'] as $route) {
            $this->putJson("/api/v1/{$route}/{$otherStore->id}", ['back_half' => $oldSlug])
                ->assertUnprocessable();
        }

        $this->assertAliasRejectsWrite(fn () => (new \App\Links\Actions\CrupdateLink(false))->execute([
            'long_url' => 'https://example.test', 'back_half' => $oldSlug,
        ]));
        $this->assertAliasRejectsWrite(fn () => (new \App\Folders\Actions\CrupdateFolder())->execute([
            'name' => 'QA Folder', 'back_half' => $oldSlug,
        ]));

        $namespace = app(\App\Stores\Actions\PublicSlugNamespace::class);
        $link = \App\Links\Models\Link::factory()->create([
            'user_id' => $other->id, 'workspace_id' => $otherStore->workspace_id,
        ]);
        $folder = \App\Folders\Models\Folder::factory()->create([
            'user_id' => $other->id, 'workspace_id' => $otherStore->workspace_id,
        ]);
        $this->assertAliasRejectsWrite(fn () => $namespace->save($link->fill(['back_half' => $oldSlug])));
        $this->assertAliasRejectsWrite(fn () => $namespace->save($folder->fill(['back_half' => $oldSlug])));

        $this->travel(29)->days();
        $this->putJson("/api/v1/stores/{$otherStore->id}", ['back_half' => $oldSlug])->assertUnprocessable();
        $this->travel(1)->days();
        $this->putJson("/api/v1/stores/{$otherStore->id}", ['back_half' => $oldSlug])
            ->assertOk()->assertJsonPath('data.back_half', $oldSlug);
        $this->assertSame($oldSlug, $otherStore->fresh()->back_half);
        $this->travelBack();
    }

    private function assertAliasRejectsWrite(callable $write): void
    {
        try {
            $write();
            $this->fail('A reserved URL was claimed.');
        } catch (\App\Stores\Actions\ReservedPublicSlug $exception) {
            $this->assertArrayHasKey('back_half', $exception->errors());
        }
    }

    public function testAliasPublicDetailRoutesRespectVisibilityAndNeverRedirectPrivateOrders(): void
    {
        $owner = $this->creator();
        $this->legacyFreePlan($owner);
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

    public function testExistingShortSlugDoesNotBlockUnrelatedStoreSettingsAndNoOtherUserMayRename(): void
    {
        $creator = $this->creator();
        $this->legacyFreePlan($creator);
        $store = $this->store($creator, $creator->workspaces()->first()->id);
        $store->update(['back_half' => 'abc']);
        $this->asCreator($creator)->putJson("/api/v1/stores/{$store->id}", [
            'name' => 'Updated display name',
            'back_half' => 'abc',
        ])->assertOk();
        $this->assertNull($store->fresh()->back_half_changed_at);

        $other = $this->creator();
        $this->asCreator($other)->putJson("/api/v1/biolinks/{$store->id}", [
            'back_half' => Str::lower(Str::random(8)),
        ])->assertForbidden();
        $this->assertSame('abc', $store->fresh()->back_half);
    }

    public function testPaidPermissionAndDowngradeUseLastActualRename(): void
    {
        $creator = $this->creator();
        $this->legacyFreePlan($creator);
        $this->subscribe($creator, $this->legacyProPlan());
        $permission = Permission::query()->firstOrCreate(['name' => 'links.create']);
        $creator->permissions()->syncWithoutDetaching([
            $permission->id => ['restrictions' => json_encode([['name' => 'back_half', 'value' => true]])],
        ]);
        $store = $this->store($creator, $creator->workspaces()->first()->id);
        $this->asCreator($creator);
        $first = Str::lower(Str::random(8));
        $second = Str::lower(Str::random(8));
        $this->putJson("/api/v1/stores/{$store->id}", ['back_half' => $first])->assertOk();
        $this->putJson("/api/v1/stores/{$store->id}", ['back_half' => $second])->assertOk();
        $this->assertSame($second, $store->fresh()->back_half);
        $creator->subscriptions()->delete();
        $this->asCreator($creator)->putJson("/api/v1/stores/{$store->id}", [
            'back_half' => Str::lower(Str::random(8)),
        ])->assertUnprocessable();
        $this->assertSame($second, $store->fresh()->back_half);
    }

    public function testAutomaticStoreNameUsesSignupUsernameWithoutRenamingExistingStore(): void
    {
        $creator = $this->creator();
        $existing = $this->store($creator, $creator->workspaces()->first()->id);
        $existingName = $existing->name;
        event(new \Common\Auth\Events\UserCreated($creator, []));
        $this->assertDatabaseHas((new Store())->getTable(), [
            'user_id' => $creator->id,
            'name' => $creator->username . ' Store',
        ]);
        $this->assertSame($existingName, $existing->fresh()->name);
    }

    public function testFreeSlugStillRespectsUniquenessAndReservedKeywordValidation(): void
    {
        $creator = $this->creator();
        $other = $this->creator();
        $this->legacyFreePlan($creator);
        $store = $this->store($creator, $creator->workspaces()->first()->id);
        $occupied = $this->store($other, $other->workspaces()->first()->id);

        settings()->save(['links.blacklist.keywords' => 'blocked']);
        $this->asCreator($creator);
        foreach ([$occupied->back_half, 'blockedone'] as $suffix) {
            $this->putJson("/api/v1/stores/{$store->id}", ['back_half' => $suffix])
                ->assertUnprocessable();
        }
        $this->assertNull($store->fresh()->back_half_changed_at);
    }

    public function testFreeSlugEditDoesNotGrantUnrelatedCustomDomainAccess(): void
    {
        $creator = $this->creator();
        $other = $this->creator();
        $this->legacyFreePlan($creator);
        $store = $this->store($creator, $creator->workspaces()->first()->id);
        $foreignDomain = \Common\Domains\CustomDomain::query()->create([
            'host' => 'https://other-store.example.test',
            'user_id' => $other->id,
            'workspace_id' => $other->workspaces()->first()->id,
            'global' => false,
        ]);
        $this->asCreator($creator)->putJson("/api/v1/stores/{$store->id}", [
            'back_half' => Str::lower(Str::random(8)),
            'domain_id' => $foreignDomain->id,
        ])->assertUnprocessable();
        $this->assertNull($store->fresh()->back_half_changed_at);

        // Even a Free owner with the pre-existing domain selection permission
        // cannot use the new URL edit path to claim another tenant's domain.
        settings()->save(['custom_domains.allow_select' => true]);
        $permission = Permission::query()->firstOrCreate(['name' => 'links.create']);
        $creator->permissions()->syncWithoutDetaching([
            $permission->id => ['restrictions' => json_encode([['name' => 'back_half', 'value' => true]])],
        ]);
        $this->asCreator($creator)->putJson("/api/v1/stores/{$store->id}", [
            'back_half' => Str::lower(Str::random(8)),
            'domain_id' => $foreignDomain->id,
        ])->assertUnprocessable();
        $this->assertNull($store->fresh()->back_half_changed_at);

        $ownDomain = \Common\Domains\CustomDomain::query()->create([
            'host' => 'https://own-store.example.test',
            'user_id' => $creator->id,
            'workspace_id' => $store->workspace_id,
            'global' => false,
        ]);
        // A legacy existing custom domain survives a Free suffix-only change.
        $store->update(['domain_id' => $ownDomain->id]);
        $this->asCreator($creator)->putJson("/api/v1/biolinks/{$store->id}", [
            'back_half' => Str::lower(Str::random(8)),
        ])->assertOk();
        $this->assertSame($ownDomain->id, $store->fresh()->domain_id);
    }

    public function testLegacyNullCapsHaveTheSamePublicApiAndSsrPricingLabel(): void
    {
        $free = $this->legacyFreePlan($this->creator());
        $pro = $this->legacyProPlan();

        $response = $this->withHeader('Referer', config('app.url'))
            ->getJson('/api/v1/billing/products?fields_preset=pricing-page')
            ->assertOk();

        foreach ([$free, $pro] as $tier) {
            $public = collect($response->json('data'))->firstWhere('id', $tier->id);
            $this->assertNotNull($public);
            $this->assertSame(1, $public['storefront_benefits']['max_storefronts']);
            $this->assertSame(1, $public['storefront_benefits']['max_stores']);
            $this->assertContains('1 storefront', $public['pricing_features']);
            $this->assertNotContains('Unlimited storefronts', $public['pricing_features']);
        }

        $this->withoutVite();
        $html = $this->get(app(\App\Core\Seo\CanonicalUrl::class)->platform('pricing'))
            ->assertOk()->getContent();
        $this->assertGreaterThanOrEqual(2, substr_count($html, '<p>1 storefront</p>'));

        $this->assertNull($free->fresh()->storefront_benefits['max_storefronts']);
        $this->assertNull($pro->fresh()->storefront_benefits['max_storefronts']);
        $this->assertSame(375, $free->fresh()->storefront_benefits['commission_bps']);
        $this->assertSame(125, $pro->fresh()->storefront_benefits['commission_bps']);
    }

    public function testLegacyFreeCapMatchesSignedInUsageAndBothStoreCreationRoutes(): void
    {
        $creator = $this->creator();
        $this->legacyFreePlan($creator);
        $this->grantCreateWithoutLegacyQuota($creator);
        $this->store($creator, $creator->workspaces()->first()->id);

        $this->asCreator($creator)->get('/api/v1/usage')
            ->assertOk()
            ->assertJsonPath('data.storefronts.total', 1)
            ->assertJsonPath('data.storefronts.used', 1)
            ->assertJsonPath('data.stores.create.allowed', false)
            ->assertJsonPath('data.biolinks.create.allowed', false);

        $this->assertBothCreationRoutesOverQuota($creator);
    }

    public function testCanonicalProStorefrontQuotaCountsAcrossOwnedWorkspaces(): void
    {
        $creator = $this->creator();
        $pro = $this->legacyProPlan();
        $this->subscribe($creator, $pro);
        $this->grantCreateWithoutLegacyQuota($creator);
        $creator->refresh();
        $this->assertSame($pro->id, $creator->getSubscriptionProduct()->id);
        $otherWorkspace = (new CreateWorkspace())->execute([
            'owner_id' => $creator->id,
            'name' => 'Second workspace',
        ]);
        $this->store($creator, $otherWorkspace->id);

        $this->asCreator($creator)->get('/api/v1/usage')
            ->assertOk()
            ->assertJsonPath('data.storefronts.total', 1)
            ->assertJsonPath('data.storefronts.used', 1)
            ->assertJsonPath('data.stores.create.allowed', false);

        $this->assertBothCreationRoutesOverQuota($creator);
    }

    public function testDelegatedStorefrontCreationUsesOwnerQuotaAndPreservesActor(): void
    {
        [$owner, $editor, $workspace] = $this->delegatedWorkspace();
        $this->asCreator($editor)->postJson('/api/v1/stores', [
            'name' => 'Delegated store',
            'workspace_id' => $workspace->id,
        ])->assertSuccessful();

        $this->assertDatabaseHas((new Store())->getTable(), [
            'name' => 'Delegated store',
            'user_id' => $editor->id,
            'workspace_id' => $workspace->id,
        ]);

        $this->asCreator($editor)
            ->get('/api/v1/usage?workspace_id='.$workspace->id)
            ->assertOk()
            ->assertJsonPath('data.storefronts.used', 1)
            ->assertJsonPath('data.storefronts.total', 1);
        $this->asCreator($owner)->get('/api/v1/usage')
            ->assertOk()
            ->assertJsonPath('data.storefronts.used', 1)
            ->assertJsonPath('data.stores.used', 1);

        $this->assertBothCreationRoutesOverQuota($editor, $workspace->id);
    }

    public function testInaccessibleWorkspaceRequestsCannotBypassPersonalQuota(): void
    {
        [$owner, $editor, $workspace, $membership] = $this->delegatedWorkspace();
        $outsider = $this->creator();
        $unrelatedWorkspace = $outsider->workspaces()->first();

        // The existing ActiveWorkspace fallback is the actor's personal
        // workspace, which already has one store and is at its own limit.
        $this->assertBothCreationRoutesOverQuota($editor, $unrelatedWorkspace->id);
        $membership->delete();
        $this->assertBothCreationRoutesOverQuota($editor, $workspace->id);

        $this->assertDatabaseMissing((new Store())->getTable(), [
            'workspace_id' => $unrelatedWorkspace->id,
            'user_id' => $editor->id,
        ]);
        $this->assertSame(0, Store::query()->where('workspace_id', $workspace->id)->count());
    }

    public function testLegacyOrphanAttributionDoesNotDoubleCountDelegatedStores(): void
    {
        [$owner, $editor, $workspace] = $this->delegatedWorkspace();
        $this->store($editor, $workspace->id);
        $this->store($owner, 0);

        $benefits = app(StorefrontBenefits::class);
        $this->assertSame(2, $benefits->storefrontCount($owner));
        $this->assertSame(1, $benefits->storefrontCount($editor));
    }

    private function legacyFreePlan(User $creator): Product
    {
        $plan = $creator->getSubscriptionProduct();
        $plan->update([
            'hidden' => false,
            'active' => true,
            'storefront_benefits' => [
                'max_products' => 5,
                'max_storefronts' => null,
                'max_stores' => null,
                'commission_bps' => 375,
            ],
        ]);

        return $plan;
    }

    private function legacyProPlan(): Product
    {
        $pro = Product::query()->where('system_key', 'pro')->first()
            ?? Product::query()->create([
                'name' => 'Pro',
                'uuid' => Str::uuid(),
                'free' => false,
                'system_key' => 'pro',
            ]);
        $pro->update([
            'hidden' => false,
            'active' => true,
            'storefront_benefits' => [
                'max_products' => null,
                'max_storefronts' => null,
                'max_stores' => null,
                'commission_bps' => 125,
            ],
        ]);

        return $pro;
    }

    private function subscribe(User $creator, Product $plan): void
    {
        $price = Price::query()->create([
            'product_id' => $plan->id,
            'amount' => 299,
            'currency' => 'ETB',
            'interval' => 'month',
            'interval_count' => 1,
        ]);
        Subscription::query()->create([
            'user_id' => $creator->id,
            'product_id' => $plan->id,
            'price_id' => $price->id,
            'gateway_name' => 'none',
            'gateway_status' => 'active',
            'renews_at' => now()->addDays(30),
        ]);
    }

    private function delegatedWorkspace(): array
    {
        $owner = $this->creator();
        $editor = $this->creator();
        $workspace = $owner->workspaces()->first();
        $role = Role::query()->create([
            'name' => 'Storefront editor '.Str::random(5),
            'type' => 'workspace',
        ]);
        foreach ($this->createPermissions() as $permission) {
            $role->permissions()->attach($permission);
        }
        $this->grantCreateWithoutLegacyQuota($owner);
        $this->grantCreateWithoutLegacyQuota($editor);

        $membership = $workspace->members()->create([
            'user_id' => $editor->id,
            'role_id' => $role->id,
            'is_owner' => false,
        ]);
        $this->store($editor, $editor->workspaces()->first()->id);

        return [$owner, $editor, $workspace, $membership];
    }

    private function grantCreateWithoutLegacyQuota(User $user): void
    {
        foreach ($this->createPermissions() as $id) {
            $user->permissions()->syncWithoutDetaching([
                $id => [
                    'restrictions' => json_encode([['name' => 'count', 'value' => 999999]]),
                ],
            ]);
        }
    }

    private function createPermissions(): array
    {
        return array_map(
            fn ($permission) => Permission::query()->firstOrCreate(['name' => $permission])->id,
            ['stores.create', 'biolinks.create'],
        );
    }

    private function assertBothCreationRoutesOverQuota(User $actor, ?int $workspaceId = null): void
    {
        foreach (['stores', 'biolinks'] as $route) {
            $payload = ['name' => 'Second Storefront'];
            if ($workspaceId !== null) {
                $payload['workspace_id'] = $workspaceId;
            }
            $this->asCreator($actor)
                ->postJson('/api/v1/'.$route, $payload)
                ->assertUnprocessable();
        }
    }

    private function store(User $actor, int $workspaceId): Store
    {
        return Store::query()->create([
            'back_half' => Str::random(8),
            'name' => 'Existing store '.Str::random(4),
            'user_id' => $actor->id,
            'workspace_id' => $workspaceId,
        ]);
    }

    private function creator(): User
    {
        $creator = User::query()->forceCreate([
            'name' => 'Creator '.Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8).'@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        (new CreateWorkspace())->createPersonalWorkspace($creator);

        return $creator;
    }

    /** Reset the browser session when changing synthetic authenticated actors. */
    private function asCreator(User $creator): static
    {
        $this->app['auth']->forgetGuards();
        $this->app['auth']->shouldUse('web');
        $this->flushSession();
        ActiveWorkspace::clearCache();

        return $this->stateful()->actingAs($creator->fresh(), 'web');
    }

    private function stateful(): static
    {
        return $this->withSession(['_token' => 'storefront-quota-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'storefront-quota-token');
    }
}
