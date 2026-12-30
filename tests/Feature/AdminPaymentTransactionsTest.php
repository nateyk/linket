<?php

namespace Tests\Feature;

use App\Models\User;
use App\Payments\Models\PaymentTransaction;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Models\StorefrontPaymentAttempt;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminPaymentTransactionsTest extends TestCase
{
    use DatabaseTransactions;

    public function testSubscriptionFilterIncludesLegacyInitialAndRenewalWithCurrencySafePagination(): void
    {
        $admin = $this->admin();
        $subscription = $this->subscription();
        $search = Str::lower(Str::random(16));
        $this->transaction($subscription, $search, 'subscription', ['status' => 'paid', 'amount' => '15.25', 'currency' => 'ETB']);
        $this->transaction($subscription, $search, 'subscription_initial', ['status' => 'paid', 'amount' => '299.00', 'currency' => 'ETB']);
        $this->transaction($subscription, $search, 'subscription_renewal', ['status' => 'paid', 'amount' => '2699.00', 'currency' => 'etb']);
        $this->transaction($subscription, $search, 'subscription', ['status' => 'paid', 'amount' => '7.50', 'currency' => 'USD']);
        $this->transaction($subscription, $search, 'subscription_renewal', ['status' => 'pending', 'amount' => '299.00', 'currency' => 'ETB']);
        $this->transaction($subscription, $search, 'subscription_renewal', ['status' => 'failed', 'amount' => '299.00', 'currency' => 'ETB']);
        $this->transaction($subscription, $search, 'digital_product', ['status' => 'paid', 'amount' => '900.00', 'currency' => 'ETB']);
        $this->transaction($subscription, $search, 'subscription', ['status' => 'paid', 'amount' => '900.00', 'currency' => 'ETB', 'gateway' => 'other']);
        $this->transaction($subscription, $search, 'subscription', ['status' => 'paid', 'amount' => '900.00', 'currency' => 'ETB', 'created_at' => now()->subDays(2)]);

        $filters = [
            'purpose' => 'subscription',
            'search' => $search,
            'date_from' => now()->toDateString(),
            'date_to' => now()->toDateString(),
            'perPage' => 2,
        ];
        $first = $this->asAdmin($admin)->getJson($this->url($filters))->assertOk()
            ->assertJsonPath('total', 6)
            ->assertJsonPath('current_page', 1)
            ->assertJsonPath('last_page', 3)
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('summary.total_count', 6)
            ->assertJsonPath('summary.paid_count', 4)
            ->assertJsonPath('summary.pending_count', 1)
            ->assertJsonPath('summary.failed_count', 1)
            ->assertJsonPath('summary.paid_total', 3013.25)
            ->assertJsonPath('summary.paid_totals_by_currency.ETB', 3013.25)
            ->assertJsonPath('summary.paid_totals_by_currency.USD', 7.5);

        $second = $this->asAdmin($admin)->getJson($this->url([...$filters, 'page' => 2]))->assertOk()
            ->assertJsonPath('current_page', 2)
            ->assertJsonPath('summary', $first->json('summary'));
        $this->assertEmpty(array_intersect(
            array_column($first->json('data'), 'id'),
            array_column($second->json('data'), 'id'),
        ));
    }

    public function testStatusAndExactPurposeConstrainBothRowsAndSummary(): void
    {
        $admin = $this->admin();
        $subscription = $this->subscription();
        $search = Str::lower(Str::random(16));
        $this->transaction($subscription, $search, 'subscription_initial', ['status' => 'paid', 'amount' => '299.00', 'currency' => 'ETB']);
        $this->transaction($subscription, $search, 'subscription_renewal', ['status' => 'paid', 'amount' => '2699.00', 'currency' => 'ETB']);
        $this->transaction($subscription, $search, 'subscription_initial', ['status' => 'pending', 'amount' => '299.00', 'currency' => 'ETB']);

        $this->asAdmin($admin)->getJson($this->url([
            'search' => $search,
            'purpose' => 'subscription_initial',
            'status' => 'paid',
        ]))->assertOk()
            ->assertJsonPath('total', 1)
            ->assertJsonPath('data.0.purpose', 'subscription_initial')
            ->assertJsonPath('summary.total_count', 1)
            ->assertJsonPath('summary.pending_count', 0)
            ->assertJsonPath('summary.paid_totals_by_currency.ETB', 299);

        $this->asAdmin($admin)->getJson($this->url([
            'search' => $search,
            'purpose' => 'subscription',
            'status' => 'pending',
        ]))->assertOk()
            ->assertJsonPath('summary.total_count', 1)
            ->assertJsonPath('summary.paid_count', 0)
            ->assertJsonPath('summary.pending_count', 1)
            ->assertJsonPath('summary.paid_total', 0)
            ->assertJsonPath('summary.paid_totals_by_currency', []);
    }

    public function testPlatformStorefrontAttemptsRemainSeparateFromLegacyTransactionList(): void
    {
        $admin = $this->admin();
        $creator = User::factory()->create();
        $workspace = app(CreateWorkspace::class)->createPersonalWorkspace($creator);
        $product = DigitalProduct::query()->create([
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
            'title' => 'Synthetic platform item',
            'status' => 'approved',
            'price_cents' => 10000,
            'currency' => 'ETB',
        ]);
        $reference = 'plat'.Str::lower(Str::random(12));
        $order = StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $creator->id,
            'buyer_email' => 'buyer@example.test',
            'currency' => 'ETB',
            'gross_amount_cents' => 10000,
            'commission_bps' => 0,
            'platform_fee_cents' => 0,
            'creator_earnings_cents' => 10000,
            'status' => StorefrontOrder::STATUS_PENDING,
            'payment_gateway' => 'chapa',
            'collection_owner' => StorefrontOrder::COLLECTION_OWNER_PLATFORM_CHAPA,
        ]);
        $attempt = StorefrontPaymentAttempt::query()->create([
            'order_id' => $order->id,
            'merchant_reference' => $reference,
            'idempotency_key' => (string) Str::uuid(),
            'amount_cents' => 10000,
            'currency' => 'ETB',
            'status' => StorefrontPaymentAttempt::STATUS_PENDING,
        ]);

        $this->asAdmin($admin)->getJson($this->url(['search' => $reference]))
            ->assertOk()->assertJsonPath('summary.total_count', 0);
        $this->asAdmin($admin)->getJson("/api/v1/admin/payment-attempts/{$attempt->id}")
            ->assertOk()
            ->assertJsonPath('reference', $reference)
            ->assertJsonPath('amount_cents', 10000)
            ->assertJsonPath('status', StorefrontPaymentAttempt::STATUS_PENDING);
    }

    public function testListRequiresAdminPermission(): void
    {
        $this->stateful()->actingAs(User::factory()->create(), 'web')
            ->getJson($this->url())->assertForbidden();
    }

    public function testInvalidPaginationAndDateFiltersAreRejected(): void
    {
        $admin = $this->admin();
        $this->asAdmin($admin)->getJson($this->url([
            'page' => 0,
            'perPage' => 101,
            'date_from' => 'not-a-date',
        ]))->assertUnprocessable()->assertJsonValidationErrors(['page', 'perPage', 'date_from']);

        $this->asAdmin($admin)->getJson($this->url([
            'date_from' => '2026-02-02',
            'date_to' => '2026-02-01',
        ]))->assertUnprocessable()->assertJsonValidationErrors('date_to');

        $this->asAdmin($admin)->getJson($this->url([
            'date_to' => '2026-02-01',
        ]))->assertOk();
    }

    private function subscription(): Subscription
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $price = Price::query()->where('product_id', $plan->id)->firstOrFail();
        return Subscription::query()->create([
            'user_id' => User::factory()->create()->id,
            'product_id' => $plan->id,
            'price_id' => $price->id,
            'gateway_name' => 'chapa',
            'gateway_status' => 'active',
            'renews_at' => now()->addMonth(),
        ]);
    }

    private function transaction(
        Subscription $subscription,
        string $search,
        string $purpose,
        array $attributes,
    ): PaymentTransaction {
        return PaymentTransaction::query()->create([
            'uuid' => (string) Str::uuid(),
            'gateway' => 'chapa',
            'payable_type' => Subscription::class,
            'payable_id' => $subscription->id,
            'purpose' => $purpose,
            'tx_ref' => 'report-'.Str::uuid(),
            'buyer_email' => $search.'@example.test',
            'verified_at' => $attributes['status'] === 'paid' ? now() : null,
            ...$attributes,
        ]);
    }

    private function admin(): User
    {
        $user = User::factory()->create();
        $user->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin']));
        return $user;
    }

    private function asAdmin(User $user): static
    {
        return $this->stateful()->actingAs($user, 'web');
    }

    private function stateful(): static
    {
        return $this->withHeader('Referer', config('app.url'));
    }

    private function url(array $filters = []): string
    {
        return '/api/v1/admin/payment-transactions?'.http_build_query($filters);
    }
}
