<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\User;
use App\Payments\Chapa\LinketChapaManager;
use App\Storefront\DigitalProductRefundService;
use App\Storefront\Jobs\SendStorefrontReceipt;
use App\Storefront\Ledger\BalanceQuery;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Ledger\JournalPostingService;
use App\Storefront\Models\DigitalProductPaymentRefund;
use App\Storefront\Models\DownloadEntitlement;
use App\Storefront\Models\StorefrontJournalEntry;
use App\Storefront\Models\StorefrontOrder;
use App\Storefront\Services\PlatformOrderRefundRequest;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;
use Tests\Unit\Support\MarketplaceTestDatabaseTrait;

final class MarketplaceRefundReferenceGuardTest extends TestCase
{
    use MarketplaceTestDatabaseTrait;

    private CreatorLedgerService $ledger;
    private DigitalProductRefundService $refunds;

    protected function setUp(): void
    {
        parent::setUp();
        config()->set('database.default', 'sqlite');
        config()->set('database.connections.sqlite.database', ':memory:');
        config()->set('store.payout_hold_days', 7);
        Queue::fake([SendStorefrontReceipt::class]);
        Mail::fake();
        Notification::fake();

        $this->createCoreTables();
        $this->createStorefrontTables();
        $this->createLedgerTables();

        $this->ledger = new CreatorLedgerService(new JournalPostingService());
        $this->refunds = new DigitalProductRefundService();
        $this->app->instance(CreatorLedgerService::class, $this->ledger);
        // Any attempted real provider operation must fail the test immediately.
        $this->mock(LinketChapaManager::class)->shouldNotReceive('platformClient');
    }

    protected function tearDown(): void
    {
        $this->dropAllTables();
        parent::tearDown();
    }

    public function testMissingPaymentReferenceCannotCreateOrCompleteProviderRefund(): void
    {
        [$order, $request] = $this->missingReferenceFixture();

        $this->assertProviderReferenceRejected($request);

        $this->assertSame(0, DigitalProductPaymentRefund::query()->count());
        $this->assertUnchangedLocalAccounting($order);
    }

    public function testMissingPaymentReferenceLeavesExistingPendingRefundUnchanged(): void
    {
        [$order, $request] = $this->missingReferenceFixture();
        $pending = DigitalProductPaymentRefund::query()->create([
            'storefront_order_id' => $order->id,
            'recorded_by' => $request->actorId,
            'amount_cents' => $request->amountCents,
            'creator_earnings_reversal_cents' => 95000,
            'platform_fee_reversal_cents' => 5000,
            'currency' => 'ETB',
            'external_reference' => $request->externalReference,
            'reason' => $request->reason,
            'status' => DigitalProductPaymentRefund::STATUS_PENDING,
        ]);

        $this->assertProviderReferenceRejected($request);

        $this->assertSame(1, DigitalProductPaymentRefund::query()->count());
        $this->assertSame(DigitalProductPaymentRefund::STATUS_PENDING, $pending->fresh()->status);
        $this->assertNull($pending->fresh()->refunded_at);
        $this->assertUnchangedLocalAccounting($order);
    }

    public function testExplicitRecordOnlyRefundRemainsIdempotentWithoutProviderReference(): void
    {
        [$order, $request] = $this->missingReferenceFixture();
        $request->withoutProviderCall();
        $refund = $this->refunds->refundPlatformOrder($request);
        $this->assertSame(DigitalProductPaymentRefund::STATUS_COMPLETED, $refund->status);
        $this->assertSame('refunded', $order->fresh()->status);
        $this->assertNotNull(DownloadEntitlement::query()->where('storefront_order_id', $order->id)->value('revoked_at'));

        // A completed reference remains an idempotent historical record.
        $request->callProvider = true;
        $this->assertSame($refund->id, $this->refunds->refundPlatformOrder($request)->id);
        $this->assertSame(1, DigitalProductPaymentRefund::query()->count());
    }

    private function missingReferenceFixture(): array
    {
        $creator = $this->seedUser(new User(['id' => 91, 'name' => 'Seller', 'email' => 'missing-reference-seller@example.test']));
        $admin = $this->seedUser(new User(['id' => 92, 'name' => 'Admin', 'email' => 'missing-reference-admin@example.test']));
        $order = $this->seedPlatformOrder($creator, $this->ledger);
        $order->latestPaymentAttempt->update(['chapa_reference' => null]);
        $order->update(['chapa_tx_ref' => null]);
        $this->createEntitlement($order);

        return [
            $order,
            PlatformOrderRefundRequest::forOrder($order, 100000, 'Synthetic refund', $admin->id)
                ->withExternalReference('missing-original-reference'),
        ];
    }

    private function assertProviderReferenceRejected(PlatformOrderRefundRequest $request): void
    {
        try {
            $this->refunds->refundPlatformOrder($request);
            $this->fail('Missing provider payment reference must reject the refund.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('order', $exception->errors());
        }
    }

    private function assertUnchangedLocalAccounting(StorefrontOrder $order): void
    {
        $this->assertSame('paid', $order->fresh()->status);
        $this->assertNull(DownloadEntitlement::query()->where('storefront_order_id', $order->id)->value('revoked_at'));
        $this->assertSame(0, StorefrontJournalEntry::query()->where('source_type', 'refund')->count());
        $balance = $this->ledger->getBalances(BalanceQuery::for($order->creator_id, 'ETB', 1));
        $this->assertSame(95000, $balance['held']);
    }
}
