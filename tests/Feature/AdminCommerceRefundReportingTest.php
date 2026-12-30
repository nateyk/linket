<?php

namespace Tests\Feature;

use App\Analytics\Actions\BuildAdminCommerceInsights;
use App\Models\User;
use App\Payments\Models\PaymentTransaction;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\Models\DigitalProductPaymentRefund;
use App\Storefront\Models\StorefrontOrder;
use Carbon\CarbonImmutable;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Str;
use Tests\TestCase;

class AdminCommerceRefundReportingTest extends TestCase
{
    use DatabaseTransactions;

    public function testSameDayFullRefundPreservesGrossAndAllReportsNetToZero(): void
    {
        $date = CarbonImmutable::parse('2025-06-12', 'UTC');
        $before = $this->report($date);
        $product = $this->product();
        $order = $this->order($product, $date->addHour(), ['gross_amount_cents' => 10000, 'status' => 'refunded']);
        $this->refund($order, $date->addHours(2), 10000);

        $report = $this->report($date);
        $this->assertSalesDelta($before, $report, ['gross' => 10000, 'refunds' => 10000, 'net' => 0, 'orders' => 1]);

        $top = collect($report['top_products'])->firstWhere('id', $product->id);
        $this->assertSame(10000, $top['gross_sales_cents']);
        $this->assertSame(10000, $top['refunds_cents']);
        $this->assertSame(0, $top['net_sales_cents']);
        $recent = collect($report['recent_orders'])->firstWhere('id', $order->id);
        $this->assertSame(10000, $recent['gross_amount_cents']);
        $this->assertSame(10000, $recent['refunds_cents']);
        $this->assertSame('refunded', $order->fresh()->status);
    }

    public function testLaterFullAndPartialRefundsRespectOriginalSaleAndRefundDates(): void
    {
        $saleDate = CarbonImmutable::parse('2025-06-15', 'UTC');
        $refundDate = $saleDate->addDay();
        $beforeSale = $this->report($saleDate);
        $beforeRefund = $this->report($refundDate);
        $product = $this->product();
        $full = $this->order($product, $saleDate->addHour(), ['gross_amount_cents' => 8000, 'status' => 'refunded']);
        $partial = $this->order($product, $saleDate->addHours(2), ['gross_amount_cents' => 12000, 'status' => 'paid']);
        $this->refund($full, $refundDate->addHour(), 8000);
        $this->refund($partial, $refundDate->addHours(2), 4000);

        $saleReport = $this->report($saleDate);
        $this->assertSalesDelta($beforeSale, $saleReport, ['gross' => 20000, 'refunds' => 0, 'net' => 20000, 'orders' => 2]);
        // A later refund-only period legitimately has negative net movement.
        $refundReport = $this->report($refundDate);
        $this->assertSalesDelta($beforeRefund, $refundReport, ['gross' => 0, 'refunds' => 12000, 'net' => -12000, 'orders' => 0]);
        $top = collect($refundReport['top_products'])->firstWhere('id', $product->id);
        $this->assertSame(0, $top['gross_sales_cents']);
        $this->assertSame(12000, $top['refunds_cents']);
        $this->assertSame(-12000, $top['net_sales_cents']);
    }

    public function testGrossOnlyIncludesPositiveCapturedChapaOrdersWithPaidTimestamp(): void
    {
        $date = CarbonImmutable::parse('2025-06-17', 'UTC');
        $before = $this->report($date);
        $product = $this->product();
        $legacy = $this->order($product, $date->addHour(), ['gross_amount_cents' => 7000, 'status' => 'fulfilled']);
        $this->order($product, $date->addHour(), ['gross_amount_cents' => 0, 'status' => 'paid', 'payment_gateway' => null, 'collection_owner' => StorefrontOrder::COLLECTION_OWNER_FREE]);
        $this->order($product, $date->addHour(), ['gross_amount_cents' => 3000, 'status' => 'pending_payment']);
        $this->order($product, null, ['gross_amount_cents' => 4000, 'status' => 'completed']);
        $this->order($product, $date->addHour(), ['gross_amount_cents' => 5000, 'status' => 'paid', 'payment_gateway' => 'other']);
        $this->order($product, $date->addHour(), ['gross_amount_cents' => 6000, 'status' => 'paid', 'currency' => 'USD']);

        $report = $this->report($date);
        $this->assertSalesDelta($before, $report, ['gross' => 7000, 'refunds' => 0, 'net' => 7000, 'orders' => 1]);
        $this->assertNotNull(collect($report['recent_orders'])->firstWhere('id', $legacy->id));
    }

    public function testSubscriptionRevenueIncludesAllVerifiedPurposesAndExcludesUnpaidOrOtherCurrency(): void
    {
        $date = CarbonImmutable::parse('2025-06-18', 'UTC');
        $before = $this->report($date);
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $subscription = Subscription::query()->create([
            'user_id' => User::factory()->create()->id,
            'product_id' => $plan->id,
            'price_id' => Price::query()->where('product_id', $plan->id)->firstOrFail()->id,
            'gateway_name' => 'chapa',
            'gateway_status' => 'active',
        ]);
        $this->payment($subscription, $date, 'subscription', ['amount' => '15.25']);
        $this->payment($subscription, $date, 'subscription_initial', ['amount' => '299.00']);
        $this->payment($subscription, $date, 'subscription_renewal', ['amount' => '2699.00']);
        $this->payment($subscription, $date, 'subscription_initial', ['amount' => '299.00', 'status' => 'pending']);
        $this->payment($subscription, $date, 'subscription_renewal', ['amount' => '299.00', 'currency' => 'USD']);
        $this->payment($subscription, $date, 'subscription_renewal', ['amount' => '299.00', 'gateway' => 'other']);

        $report = $this->report($date);
        $this->assertSame($before['subscriptions']['revenue_cents'] + 301325, $report['subscriptions']['revenue_cents']);
    }

    private function report(CarbonImmutable $date): array
    {
        config()->set('storefront.currency', 'ETB');
        return app(BuildAdminCommerceInsights::class)->execute($date->startOfDay(), $date->endOfDay());
    }

    private function assertSalesDelta(array $before, array $report, array $delta): void
    {
        foreach ([
            'gross_sales_cents' => $delta['gross'],
            'refunds_cents' => $delta['refunds'],
            'net_sales_cents' => $delta['net'],
            'platform_fees_cents' => (int) round($delta['net'] * 0.1),
            'creator_earnings_cents' => (int) round($delta['net'] * 0.9),
            'paid_orders' => $delta['orders'],
        ] as $field => $change) {
            $this->assertSame($before['sales'][$field] + $change, $report['sales'][$field], $field);
        }
        $this->assertSame(collect($before['trend'])->sum('net_sales_cents') + $delta['net'], collect($report['trend'])->sum('net_sales_cents'));
    }

    private function product(): DigitalProduct
    {
        $creator = User::factory()->create();
        $workspace = app(CreateWorkspace::class)->createPersonalWorkspace($creator);
        return DigitalProduct::query()->create([
            'user_id' => $creator->id,
            'workspace_id' => $workspace->id,
            'title' => 'Synthetic refund reporting product',
            'status' => 'approved',
            'price_cents' => 10000,
            'currency' => 'ETB',
        ]);
    }

    private function order(
        DigitalProduct $product,
        ?CarbonImmutable $paidAt,
        array $attributes,
    ): StorefrontOrder {
        $gross = $attributes['gross_amount_cents'];
        return StorefrontOrder::query()->create([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $product->user_id,
            'buyer_email' => 'customer-'.Str::random(8).'@example.test',
            'currency' => 'ETB',
            'gross_amount_cents' => $gross,
            'commission_bps' => 1000,
            'platform_fee_percent' => 10,
            'platform_fee_cents' => (int) round($gross * 0.1),
            'creator_earnings_cents' => (int) round($gross * 0.9),
            'payment_gateway' => 'chapa',
            'paid_at' => $paidAt,
            ...$attributes,
        ]);
    }

    private function refund(StorefrontOrder $order, CarbonImmutable $refundedAt, int $amount): void
    {
        DigitalProductPaymentRefund::query()->create([
            'storefront_order_id' => $order->id,
            'recorded_by' => $order->creator_id,
            'amount_cents' => $amount,
            'creator_earnings_reversal_cents' => (int) round($amount * 0.9),
            'platform_fee_reversal_cents' => (int) round($amount * 0.1),
            'currency' => $order->currency,
            'external_reference' => 'synthetic-'.Str::uuid(),
            'reason' => 'Synthetic recorded refund',
            'status' => DigitalProductPaymentRefund::STATUS_COMPLETED,
            'refunded_at' => $refundedAt,
        ]);
    }

    private function payment(Subscription $subscription, CarbonImmutable $date, string $purpose, array $attributes): void
    {
        PaymentTransaction::query()->create([
            'uuid' => (string) Str::uuid(),
            'gateway' => 'chapa',
            'payable_type' => Subscription::class,
            'payable_id' => $subscription->id,
            'purpose' => $purpose,
            'tx_ref' => 'synthetic-'.Str::uuid(),
            'currency' => 'ETB',
            'status' => 'paid',
            'verified_at' => $date,
            ...$attributes,
        ]);
    }
}
