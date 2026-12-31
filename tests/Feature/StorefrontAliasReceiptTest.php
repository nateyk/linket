<?php

namespace Tests\Feature;

use App\Stores\Models\Store;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\Support\InteractsWithStorefrontAliases;
use Tests\TestCase;

class StorefrontAliasReceiptTest extends TestCase
{
    use DatabaseTransactions, InteractsWithStorefrontAliases;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seedAliasFreePlan();
    }

    public function test_renamed_store_receipts_require_the_original_token_and_active_store_alias(): void
    {
        $owner = $this->creator();
        $other = $this->creator();
        $store = $this->store($owner, $owner->workspaces()->first()->id);
        $otherStore = $this->store($other, $other->workspaces()->first()->id);
        $product = \App\Storefront\Models\DigitalProduct::query()->create([
            'workspace_id' => $store->workspace_id,
            'user_id' => $owner->id,
            'title' => 'QA receipt product',
            'price_cents' => 1000,
            'currency' => 'ETB',
            'status' => 'approved',
            'approved_at' => now(),
            'type' => 'digital',
        ]);
        $product->biolinks()->attach($store->id);
        $this->withoutVite();
        $oldSlug = $store->back_half;
        $newSlug = Str::lower(Str::random(8));
        $reference = 'lk-alias-'.Str::random(12);
        $order = \App\Storefront\Models\StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'biolink_id' => $store->id,
            'creator_id' => $product->user_id,
            'buyer_email' => 'buyer@example.test',
            'currency' => 'ETB',
            'gross_amount_cents' => 1000,
            'commission_bps' => 500,
            'platform_fee_percent' => 5,
            'platform_fee_cents' => 50,
            'creator_earnings_cents' => 950,
            // Paid test-only order: synchronization immediately returns and
            // never invokes a payment provider or creates a real transaction.
            'status' => 'paid',
            'chapa_tx_ref' => $reference,
        ]);

        $this->travelTo(now()->startOfSecond());
        app(\App\Stores\Actions\PublicSlugNamespace::class)->save($store->fill(['back_half' => $newSlug]));
        \Common\Workspaces\ActiveWorkspace::clearCache();

        $suffix = "/products/{$product->id}/orders/{$order->uuid}/success";
        $oldUrl = "/{$oldSlug}{$suffix}";
        $newUrl = "/{$newSlug}{$suffix}";
        foreach ([$oldUrl, $newUrl] as $url) {
            $response = $this->get($url.'?tx_ref='.$reference);
            $response->assertOk()->assertHeaderMissing('Location');
            $response->assertHeader('X-Robots-Tag', 'noindex, nofollow');
            $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
            $this->getJson($url.'?tx_ref=incorrect')->assertForbidden();
        }
        $this->get("/{$otherStore->back_half}{$suffix}?tx_ref={$reference}")->assertNotFound();

        $this->assertRetargetingCannotRedirectReceipt($store, [$oldUrl, $newUrl], $reference);

        $this->travel(29)->days();
        $this->get($oldUrl.'?tx_ref='.$reference)->assertOk()->assertHeaderMissing('Location');
        $this->travel(1)->days();
        $this->get($oldUrl.'?tx_ref='.$reference)->assertNotFound();
        app(\App\Stores\Actions\PublicSlugNamespace::class)->save($otherStore->fill(['back_half' => $oldSlug]));
        $this->get($oldUrl.'?tx_ref='.$reference)->assertNotFound();
        $this->get($newUrl.'?tx_ref='.$reference)->assertOk()->assertHeaderMissing('Location');
        $this->assertSame('paid', $order->fresh()->status);
        $this->travelBack();
    }

    private function assertRetargetingCannotRedirectReceipt(Store $store, array $urls, string $reference): void
    {
        // A public expiration-click rule can retarget an ordinary storefront,
        // but never a private receipt containing the purchaser's payment token.
        $rule = $store->rules()->create([
            'type' => 'exp_clicks', 'key' => '0', 'value' => 'https://example.test/expired',
        ]);
        try {
            foreach ($urls as $url) {
                $this->getJson($url.'?tx_ref='.$reference)
                    ->assertNotFound()
                    ->assertHeaderMissing('Location')
                    ->assertDontSee($reference);
            }
        } finally {
            $rule->delete();
        }
    }
}
