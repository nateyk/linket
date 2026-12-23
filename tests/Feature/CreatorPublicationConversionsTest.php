<?php

namespace Tests\Feature;

use App\Analytics\CreatorConversionDelivery;
use App\Analytics\CreatorPublicationConversions;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Common\Files\FileEntry;
use Common\Permissions\Models\Permission;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class CreatorPublicationConversionsTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withCredentials()->withSession(['_token' => 'test-csrf-token'])
            ->withHeader('Origin', config('app.url'))
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'test-csrf-token');
        config([
            'creator_analytics.measurement_protocol_secret' => 'isolated-test-secret',
        ]);
        settings()->set('analytics.tracking_code', 'G-TEST123');
        Http::preventStrayRequests();
        Http::fake();
    }

    protected function tearDown(): void
    {
        ActiveWorkspace::clearCache();
        parent::tearDown();
    }

    public function test_delayed_approval_is_delivered_once_without_returning_to_the_browser(): void
    {
        [$creator, $product] = $this->product();
        $token = $this->grant($creator);
        $this->withCookie('creator_conversion_grant', $token)
            ->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->actingAs($creator)->postJson("/api/v1/items/{$product->id}/submit")->assertOk();
        $this->assertSame('pending_approval', $product->fresh()->status);
        $this->assertDatabaseCount('creator_conversion_events', 0);
        $this->assertDatabaseHas('creator_publication_authorizations', ['product_id' => $product->id]);

        $admin = User::factory()->create();
        $admin->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin']));
        $this->actingAs($admin)->postJson("/api/v1/admin/items/{$product->id}/approve")->assertOk();
        $this->assertSame('approved', $product->fresh()->status);
        $this->assertDatabaseHas('creator_conversion_events', [
            'user_id' => $creator->id, 'event_name' => CreatorPublicationConversions::EVENT, 'status' => 'pending',
        ]);

        app(CreatorConversionDelivery::class)->drain();
        app(CreatorConversionDelivery::class)->drain();
        $this->assertDatabaseHas('creator_conversion_events', ['user_id' => $creator->id, 'status' => 'sent']);
        Http::assertSentCount(1);
        Http::assertSent(fn ($request) => $request['client_id'] === '12345.67890'
            && $request['events'][0]['name'] === CreatorPublicationConversions::EVENT
            && !isset($request['user_id']));

        DB::transaction(fn () => app(CreatorPublicationConversions::class)->recordListing($product->fresh()));
        $this->assertDatabaseCount('creator_conversion_events', 1);
    }

    public function test_withdrawal_cancels_pending_approval_and_delivery(): void
    {
        [$creator, $product] = $this->product();
        $token = $this->grant($creator);
        $this->withCookie('creator_conversion_grant', $token)
            ->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->actingAs($creator)->postJson("/api/v1/items/{$product->id}/submit")->assertOk();
        $this->postJson('/api/v1/creator-conversion/consent', ['decision' => 'denied'])->assertNoContent();
        $this->assertDatabaseMissing('creator_conversion_consents', ['user_id' => $creator->id]);
        $this->assertDatabaseMissing('creator_publication_authorizations', ['product_id' => $product->id]);

        $admin = User::factory()->create();
        $admin->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin']));
        $this->actingAs($admin)->postJson("/api/v1/admin/items/{$product->id}/approve")->assertOk();
        app(CreatorConversionDelivery::class)->drain();
        $this->assertDatabaseCount('creator_conversion_events', 0);
        Http::assertNothingSent();
    }

    public function test_a_different_browser_cannot_use_an_existing_grant(): void
    {
        [$creator, $product] = $this->product();
        $this->grant($creator);
        // No grant cookie on this browser, even when its ordinary consent cookie is granted.
        $this->withCookie('creator_conversion_grant', 'different-browser')
            ->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->actingAs($creator)->postJson("/api/v1/items/{$product->id}/submit")->assertOk();
        $admin = User::factory()->create();
        $admin->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin']));
        $this->actingAs($admin)->postJson("/api/v1/admin/items/{$product->id}/approve")->assertOk();
        $this->assertDatabaseCount('creator_conversion_events', 0);
        Http::assertNothingSent();
    }

    public function test_grants_require_explicit_consent_and_privacy_signal_blocks_them(): void
    {
        [$creator] = $this->product();
        $this->actingAs($creator)->postJson('/api/v1/creator-conversion/consent', [
            'decision' => 'granted', 'client_id' => '12345.67890',
        ])->assertUnprocessable();
        $this->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->withHeader('Sec-GPC', '1')->postJson('/api/v1/creator-conversion/consent', [
                'decision' => 'granted', 'client_id' => '12345.67890',
            ])->assertUnprocessable();
        $this->assertDatabaseMissing('creator_conversion_consents', ['user_id' => $creator->id]);
    }

    public function test_withdrawal_after_listing_prevents_delivery(): void
    {
        [$creator, $product] = $this->product();
        $token = $this->grant($creator);
        $this->withCookie('creator_conversion_grant', $token)
            ->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->actingAs($creator)->postJson("/api/v1/items/{$product->id}/submit")->assertOk();
        $admin = User::factory()->create();
        $admin->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin']));
        $this->actingAs($admin)->postJson("/api/v1/admin/items/{$product->id}/approve")->assertOk();
        $this->actingAs($creator)->postJson('/api/v1/creator-conversion/consent', ['decision' => 'denied'])->assertNoContent();
        app(CreatorConversionDelivery::class)->drain();
        $this->assertDatabaseHas('creator_conversion_events', ['user_id' => $creator->id, 'status' => 'cancelled']);
        Http::assertNothingSent();
    }

    public function test_immediate_publication_records_once_and_waits_for_delivery_configuration(): void
    {
        [$creator, $product] = $this->product();
        settings()->set('product.adding_requires_review', 0);
        $token = $this->grant($creator);
        $this->withCookie('creator_conversion_grant', $token)
            ->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->actingAs($creator)->postJson("/api/v1/items/{$product->id}/submit")->assertOk();
        $this->assertSame('approved', $product->fresh()->status);
        $this->assertNotNull($product->fresh()->first_listed_at);
        config(['creator_analytics.measurement_protocol_secret' => null]);
        app(CreatorConversionDelivery::class)->drain();
        $this->assertDatabaseHas('creator_conversion_events', ['user_id' => $creator->id, 'status' => 'pending']);
        Http::assertNothingSent();
        config(['creator_analytics.measurement_protocol_secret' => 'isolated-test-secret']);
        app(CreatorConversionDelivery::class)->drain();
        app(CreatorConversionDelivery::class)->drain();
        Http::assertSentCount(1);
    }

    public function test_uncertain_delivery_is_not_resent(): void
    {
        [$creator, $product] = $this->product();
        settings()->set('product.adding_requires_review', 0);
        $token = $this->grant($creator);
        $this->withCookie('creator_conversion_grant', $token)
            ->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->actingAs($creator)->postJson("/api/v1/items/{$product->id}/submit")->assertOk();
        $attempts = 0;
        Http::fake(function () use (&$attempts) {
            $attempts++;
            throw new \RuntimeException('Simulated uncertain delivery');
        });
        app(CreatorConversionDelivery::class)->drain();
        app(CreatorConversionDelivery::class)->drain();
        $this->assertSame(1, $attempts);
        $this->assertDatabaseHas('creator_conversion_events', ['user_id' => $creator->id, 'status' => 'unknown']);
    }

    public function test_a_later_consented_listing_is_not_mistaken_for_the_first(): void
    {
        [$creator, $product] = $this->product();
        settings()->set('product.adding_requires_review', 0);
        $this->actingAs($creator)->postJson("/api/v1/items/{$product->id}/submit")->assertOk();
        $this->assertDatabaseHas('creator_first_listings', ['user_id' => $creator->id]);

        $second = DigitalProduct::query()->create([
            'user_id' => $creator->id, 'workspace_id' => $product->workspace_id,
            'title' => 'Second guide', 'type' => 'digital', 'price_cents' => 1000,
            'currency' => 'ETB', 'status' => 'draft',
        ]);
        $second->files()->attach($product->files()->pluck('file_entries.id'));
        $token = $this->grant($creator);
        $this->withCookie('creator_conversion_grant', $token)
            ->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->actingAs($creator)->postJson("/api/v1/items/{$second->id}/submit")->assertOk();
        $this->assertSame('approved', $second->fresh()->status);
        $this->assertDatabaseCount('creator_conversion_events', 0);
    }

    private function grant(User $creator): string
    {
        $response = $this->withUnencryptedCookie('linket_analytics_consent', 'granted')
            ->actingAs($creator)->postJson('/api/v1/creator-conversion/consent', [
                'decision' => 'granted', 'client_id' => '12345.67890',
            ])->assertNoContent();

        return $response->getCookie('creator_conversion_grant')->getValue();
    }

    private function product(): array
    {
        $creator = User::factory()->create();
        $workspace = (new CreateWorkspace())->createPersonalWorkspace($creator);
        $file = FileEntry::query()->create([
            'name' => 'guide.pdf', 'file_name' => 'guide.pdf', 'mime' => 'application/pdf',
            'extension' => 'pdf', 'file_size' => 1024, 'workspace_id' => $workspace->id, 'owner_id' => $creator->id,
        ]);
        $product = DigitalProduct::query()->create([
            'user_id' => $creator->id, 'workspace_id' => $workspace->id, 'title' => 'Test guide',
            'type' => 'digital', 'price_cents' => 1000, 'currency' => 'ETB', 'status' => 'draft',
        ]);
        $product->files()->attach($file->id);

        return [$creator, $product];
    }
}
