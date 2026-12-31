<?php

namespace Tests\Feature;

use App\Models\User;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\Support\InteractsWithStorefrontAliases;
use Tests\TestCase;

class StorefrontUrlAliasReservationTest extends TestCase
{
    use DatabaseTransactions, InteractsWithStorefrontAliases;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedAliasFreePlan();
    }

    public function testAliasBlocksAllPublicNamespaceWritersUntilExactExpiry(): void
    {
        $owner = $this->creator();
        $other = $this->creator();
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
        // Direct action-level second claim cannot race past form validation.
        $this->assertAliasRejectsWrite(fn () => $namespace->save($link->fresh()->fill(['back_half' => $oldSlug])));
        $this->travelBack();
    }

    public function testCustomDomainAliasReservesOnlyItsActualNamespace(): void
    {
        $owner = $this->creator();
        $other = $this->creator();
        $store = $this->store($owner, $owner->workspaces()->first()->id);
        $domain = \Common\Domains\CustomDomain::query()->create([
            'host' => 'https://alias-domain.example.test', 'user_id' => $owner->id,
            'workspace_id' => $store->workspace_id, 'global' => false,
        ]);
        $store->update(['domain_id' => $domain->id]);
        $oldSlug = $store->back_half;
        $namespace = app(\App\Stores\Actions\PublicSlugNamespace::class);
        $namespace->save($store->fill(['back_half' => Str::lower(Str::random(8))]));

        $this->assertDatabaseHas('storefront_url_aliases', [
            'store_id' => $store->id, 'domain_id' => $domain->id, 'back_half' => $oldSlug,
        ]);
        $this->assertDatabaseMissing('storefront_url_aliases', [
            'store_id' => $store->id, 'domain_id' => 0, 'back_half' => $oldSlug,
        ]);
        $folder = $namespace->save(new \App\Folders\Models\Folder([
            'name' => 'Independent default domain', 'user_id' => $other->id,
            'workspace_id' => $other->workspaces()->first()->id,
            'domain_id' => 0, 'back_half' => $oldSlug, 'clicks_count' => 0,
        ]));
        $this->assertSame($oldSlug, $folder->back_half);

        $this->assertAliasRejectsWrite(fn () => $namespace->save(new \App\Links\Models\Link([
            'long_url' => 'https://example.test', 'type' => 'direct', 'user_id' => $other->id,
            'workspace_id' => $other->workspaces()->first()->id,
            'domain_id' => $domain->id, 'back_half' => $oldSlug,
        ])));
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

}
