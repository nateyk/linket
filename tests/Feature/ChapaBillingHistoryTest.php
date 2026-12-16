<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutbox;
use App\Notifications\NotificationOutboxMessage;
use App\Payments\Models\ChapaSubscriptionNotice;
use App\Payments\Models\PaymentTransaction;
use App\Payments\Notifications\ChapaRenewalReminder;
use Common\Billing\Models\Price;
use Common\Billing\Models\Product;
use Common\Billing\Subscription;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

final class ChapaBillingHistoryTest extends TestCase
{
    use DatabaseTransactions;

    public function testChapaProHistoryIsRestrictedToTheAuthenticatedCreator(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $price = Price::query()->where('product_id', $plan->id)
            ->where('currency', 'ETB')->where('interval', 'month')->firstOrFail();
        $creator = User::factory()->create();
        $other = User::factory()->create();
        $ownSubscription = $this->subscription($creator, $plan, $price);
        $otherSubscription = $this->subscription($other, $plan, $price);

        $payment = $this->payment($ownSubscription, 'paid', 'lk-my-chapa-payment-1');
        $this->payment($otherSubscription, 'paid', 'lk-other-chapa-payment-1');

        $this->stateful()->actingAs($creator, 'sanctum')
            ->getJson('/api/v1/billing/chapa/history')
            ->assertOk()
            ->assertJsonPath('subscription_gateway', 'chapa')
            ->assertJsonPath('pro_subscription.payments.0.status', 'paid')
            ->assertJsonPath('pro_subscription.payments.0.amount_cents', 50000)
            ->assertJsonPath('pro_subscription.payments.0.transaction_reference', 'lk-my-chapa-payment-1')
            ->assertJsonPath('pro_subscription.payments.0.receipt_url', "/billing/chapa/receipts/{$payment->uuid}")
            ->assertJsonCount(1, 'pro_subscription.payments')
            ->assertDontSee('lk-other-chapa-payment-1');
    }

    public function testPendingChapaSubscriptionIsNeverReportedAsPaid(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $price = Price::query()->where('product_id', $plan->id)
            ->where('currency', 'ETB')->where('interval', 'month')->firstOrFail();
        $creator = User::factory()->create();
        $subscription = $this->subscription($creator, $plan, $price);
        $this->payment($subscription, 'pending', 'lk-pending-chapa-payment-1');

        $this->stateful()->actingAs($creator, 'sanctum')
            ->getJson('/api/v1/billing/chapa/history')
            ->assertOk()
            ->assertJsonPath('pro_subscription.payments.0.status', 'pending_payment')
            ->assertJsonPath('pro_subscription.payments.0.receipt_url', null)
            ->assertJsonPath('pro_subscription.pending_payment.amount_cents', 50000);
    }

    public function testOnlyTheSubscriptionOwnerCanDownloadTheVerifiedPaymentReceipt(): void
    {
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $price = $plan->prices()->where('currency', 'ETB')->firstOrFail();
        $creator = User::factory()->create();
        $subscription = $this->subscription($creator, $plan, $price);
        $payment = $this->payment($subscription, 'paid', 'lk-paid-chapa-receipt');
        $pending = $this->payment($subscription, 'pending', 'lk-pending-chapa-receipt');

        $url = route('billing.chapa.receipt', ['payment' => $payment->uuid]);
        $this->get($url)->assertRedirect(route('login'));
        $this->actingAs(User::factory()->create())->get($url)->assertNotFound();
        $this->actingAs($creator)->get(route('billing.chapa.receipt', ['payment' => $pending->uuid]))
            ->assertNotFound();

        $receipt = $this->get($url)
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf')
            ->assertDownload("linket-pro-{$payment->uuid}.pdf");
        $this->assertStringContainsString('no-store', $receipt->headers->get('Cache-Control'));
        $this->assertStringStartsWith('%PDF-', $receipt->getContent());
    }

    public function testChapaRenewalNoticesFollowTheCurrentCycle(): void
    {
        Notification::fake();
        config()->set('broadcasting.default', 'null');
        $this->travelTo(now()->startOfSecond());
        $creator = User::factory()->create();
        $plan = Product::query()->where('system_key', 'pro')->firstOrFail();
        $price = $plan->prices()->where('currency', 'ETB')->firstOrFail();
        $subscription = $this->subscription($creator, $plan, $price);
        $subscription->update(['renews_at' => now()->addDays(7)]);

        $this->artisan('billing:process-chapa-renewals')->assertSuccessful();
        $this->artisan('billing:process-chapa-renewals')->assertSuccessful();
        Notification::assertSentToTimes($creator, ChapaRenewalReminder::class, 1);
        $first = ChapaSubscriptionNotice::query()->where('subscription_id', $subscription->id)->sole();

        $this->travel(30)->days();
        $subscription->update(['renews_at' => now()->addDays(7)]);
        $this->artisan('billing:process-chapa-renewals')->assertSuccessful();
        Notification::assertSentToTimes($creator, ChapaRenewalReminder::class, 2);
        $this->assertFalse($first->canDeliverTo($creator));
        $this->assertSame(0, app(NotificationOutbox::class)->drain());
        $this->assertDatabaseHas('notification_outbox', [
            'aggregate_id' => $first->id,
            'event_type' => NotificationEventType::ChapaSubscriptionChanged->value,
            'outcome' => 'skipped',
        ]);
        $this->assertSame(1, $creator->notifications()->count());

        $this->travel(8)->days();
        $this->artisan('billing:process-chapa-renewals')->assertSuccessful();
        $this->assertSame('past_due', $subscription->fresh()->gateway_status);
        $this->travel(7)->days();
        $this->artisan('billing:process-chapa-renewals')->assertSuccessful();
        $this->assertSame('expired', $subscription->fresh()->gateway_status);
        $this->assertSame(0, app(NotificationOutbox::class)->drain());
        $this->assertSame(2, $creator->notifications()->count());
        $this->assertSame(4, NotificationOutboxMessage::query()->where('recipient_id', $creator->id)
            ->where('event_type', NotificationEventType::ChapaSubscriptionChanged)->count());
        $this->travelBack();
    }

    private function subscription(User $creator, Product $plan, Price $price): Subscription
    {
        return Subscription::query()->create([
            'user_id' => $creator->id,
            'product_id' => $plan->id,
            'price_id' => $price->id,
            'gateway_name' => 'chapa',
            'gateway_status' => 'active',
            'renews_at' => now()->addMonth(),
        ]);
    }

    private function payment(Subscription $subscription, string $status, string $reference): PaymentTransaction
    {
        return PaymentTransaction::query()->create([
            'uuid' => (string) Str::uuid(),
            'gateway' => 'chapa',
            'payable_type' => Subscription::class,
            'payable_id' => $subscription->id,
            'purpose' => 'subscription_initial',
            'tx_ref' => $reference,
            'amount' => '500.00',
            'currency' => 'ETB',
            'status' => $status,
            'verified_at' => $status === 'paid' ? now() : null,
        ]);
    }
    private function stateful(): static
    {
        return $this->withSession(['_token' => 'chapa-history-csrf'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'chapa-history-csrf');
    }

}
