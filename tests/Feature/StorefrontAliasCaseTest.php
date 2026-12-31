<?php

namespace Tests\Feature;

use App\Stores\Actions\PublicSlugNamespace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\Support\InteractsWithStorefrontAliases;
use Tests\TestCase;

class StorefrontAliasCaseTest extends TestCase
{
    use DatabaseTransactions, InteractsWithStorefrontAliases;

    public function test_case_variant_alias_renews_only_on_a_later_actual_storefront_rename(): void
    {
        $this->seedAliasFreePlan();
        $creator = $this->creator();
        $store = $this->store($creator, $creator->workspaces()->first()->id);
        $original = 'case'.Str::lower(Str::random(4));
        $store->update(['back_half' => $original]);
        $this->travelTo(now()->startOfSecond());
        $namespace = app(PublicSlugNamespace::class);

        // The same MySQL-collated public path can have different displayed casing.
        // This persistence-level test exercises the existing unrestricted Paid writer.
        $store = $namespace->save($store->fill(['back_half' => strtoupper($original)]));
        $this->travel(1)->days();
        $new = Str::lower(Str::random(8));
        $namespace->save($store->fill(['back_half' => $new]));
        $expiry = now()->addDays(30);
        $this->assertDatabaseHas('storefront_url_aliases', [
            'store_id' => $store->id, 'domain_id' => 0, 'back_half' => $original,
            'expires_at' => $expiry->toDateTimeString(),
        ]);

        // Simulate a pre-existing duplicate legacy record, outside production
        // claim APIs. Renaming it away must not overwrite another owner's alias.
        $this->travel(1)->days();
        $other = $this->creator();
        $legacy = $this->store($other, $other->workspaces()->first()->id);
        $legacy->update(['back_half' => $original]);
        $namespace->save($legacy->fill(['back_half' => Str::lower(Str::random(8))]));
        $this->assertDatabaseHas('storefront_url_aliases', [
            'store_id' => $store->id, 'domain_id' => 0, 'back_half' => $original,
            'expires_at' => $expiry->toDateTimeString(),
        ]);

        $this->withoutVite();
        $this->travel(28)->days();
        $destination = app(\App\Core\Seo\CanonicalUrl::class)->storefront(['back_half' => $new]);
        $this->get("/{$original}")->assertStatus(302)->assertRedirect($destination);
        $this->travel(1)->days();
        $this->get("/{$original}")->assertNotFound();
        $this->travelBack();
    }
}
