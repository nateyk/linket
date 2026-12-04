<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\User;
use App\Notifications\NotificationEventType;
use App\Notifications\NotificationOutboxMessage;
use App\Storefront\DigitalProductRefundService;
use App\Storefront\Jobs\SendStorefrontReceipt;
use App\Storefront\Ledger\AccountCodes;
use App\Storefront\Ledger\BalanceQuery;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Ledger\Exceptions\InsufficientBalanceException;
use App\Storefront\Ledger\JournalPostingService;
use App\Storefront\Models\DigitalProductPaymentRefund;
use App\Storefront\Models\DownloadEntitlement;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontJournalLine;
use App\Storefront\Notifications\CreatorFinanceNotifications;
use App\Storefront\Services\MarketplaceReconciliationService;
use App\Storefront\Services\PlatformOrderRefundRequest;
use Carbon\Carbon;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Queue;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;
use Tests\Unit\Support\MarketplaceMockConfig;
use Tests\Unit\Support\MarketplaceTestDatabaseTrait;

class MarketplaceRefundServiceTest extends TestCase
{
    use MarketplaceTestDatabaseTrait;

    private CreatorLedgerService $creatorLedger;
    private DigitalProductRefundService $refundService;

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

        $this->creatorLedger = new CreatorLedgerService(new JournalPostingService());
        $this->refundService = new DigitalProductRefundService();
        $this->app->instance(CreatorLedgerService::class, $this->creatorLedger);
        $this->app->instance(DigitalProductRefundService::class, $this->refundService);
    }

    protected function tearDown(): void
    {
        $this->dropAllTables();
        parent::tearDown();
    }

    #[DataProvider('refundScenarioProvider')]
    public function testPlatformOrderRefundScenarios(array $scenario): void
    {
        $creator = $this->seedUser(new User(['id' => rand(100, 999), 'email' => 'seller_' . uniqid() . '@test.com', 'name' => 'Seller']));
        $admin = $this->seedUser(new User(['id' => rand(1000, 1999), 'email' => 'admin_' . uniqid() . '@test.com', 'name' => 'Admin']));
        $order = $this->seedPlatformOrder($creator, $this->creatorLedger);
        $order->latestPaymentAttempt->update([
            'verification_data' => [CreatorFinanceNotifications::MODE_FIELD => 'live'],
        ]);
        $this->createEntitlement($order);

        $this->bindMockChapaClient(MarketplaceMockConfig::forRefund('REF-CHAPA-' . $scenario['refund_amount']));
        $request = PlatformOrderRefundRequest::forOrder($order, $scenario['refund_amount'], 'Customer dispute', $admin->id)
            ->withExternalReference('refund-notice-01');
        $refund = $this->refundService->refundPlatformOrder($request);
        $this->assertSame($refund->id, $this->refundService->refundPlatformOrder($request)->id);
        $message = NotificationOutboxMessage::query()->where('event_type', NotificationEventType::ChapaRefundRecorded)->sole();
        $this->assertSame($refund->id, $message->aggregate_id);
        $this->assertSame($scenario['refund_amount'], $message->financial_details['amount']);
        $this->assertSame($scenario['revoke'], $message->financial_details['fully_refunded']);

        $this->assertSame($scenario['refund_amount'], $refund->amount_cents);
        $this->assertSame($scenario['earnings_reversal'], $refund->creator_earnings_reversal_cents);
        $this->assertSame($scenario['fee_reversal'], $refund->platform_fee_reversal_cents);

        $order->refresh();
        $this->assertSame($scenario['status'], $order->status);

        $revokedAt = DownloadEntitlement::query()->where('storefront_order_id', $order->id)->value('revoked_at');
        if ($scenario['revoke']) {
            $this->assertNotNull($revokedAt);
        } else {
            $this->assertNull($revokedAt);
        }

        $balances = $this->creatorLedger->getBalances(BalanceQuery::for($creator->id, 'ETB', 1));
        $this->assertSame($scenario['remaining_held'], $balances['held']);
        $this->assertSame(0, $balances['deficit']);
        $this->assertTrue(app(MarketplaceReconciliationService::class)->auditLedgerIntegrity()->isBalanced);
    }

    public static function refundScenarioProvider(): array
    {
        return [
            'full refund reverses commission and held liability with customer revocation' => [[
                'refund_amount' => 100000,
                'earnings_reversal' => 95000,
                'fee_reversal' => 5000,
                'status' => 'refunded',
                'revoke' => true,
                'remaining_held' => 0,
            ]],
            'partial refund keeps order status paid and preserves customer access' => [[
                'refund_amount' => 40000,
                'earnings_reversal' => 38000,
                'fee_reversal' => 2000,
                'status' => 'paid',
                'revoke' => false,
                'remaining_held' => 57000,
            ]],
        ];
    }

    public function testPartialRefundCannotReleaseOriginalGrossEscrowAsWithdrawable(): void
    {
        $creator = $this->seedUser(new User(['id' => 41, 'email' => 'creator_held_refund@test.com', 'name' => 'Creator']));
        $admin = $this->seedUser(new User(['id' => 42, 'email' => 'admin_held_refund@test.com', 'name' => 'Admin']));
        $order = $this->seedPlatformOrder($creator, $this->creatorLedger, Carbon::now()->subDays(8));

        $this->refundService->refundPlatformOrder(
            PlatformOrderRefundRequest::forOrder($order, 40000, 'Synthetic partial refund', $admin->id)
                ->withoutProviderCall()
        );

        $query = BalanceQuery::for($creator->id, 'ETB', 1);
        $this->assertSame(57000, $this->creatorLedger->getBalances($query)['held']);
        $this->assertSame(1, app(MarketplaceReconciliationService::class)->releaseMaturedEscrow());

        $balances = $this->creatorLedger->getBalances($query);
        $this->assertSame(0, $balances['held']);
        $this->assertSame(57000, $balances['available']);
        $this->assertSame(57000, $this->creatorLedger->getWithdrawableBalance($query));
        $this->assertTrue(app(MarketplaceReconciliationService::class)->auditLedgerIntegrity()->isBalanced);
        $this->assertSame(0, app(MarketplaceReconciliationService::class)->releaseMaturedEscrow());
    }

    public function testRefundAfterHoldReleaseCannotConsumeAnotherOrdersHeldEscrow(): void
    {
        $creator = $this->seedUser(new User(['id' => 43, 'email' => 'creator_separate_escrow@test.com', 'name' => 'Creator']));
        $admin = $this->seedUser(new User(['id' => 44, 'email' => 'admin_separate_escrow@test.com', 'name' => 'Admin']));
        $first = $this->seedPlatformOrder($creator, $this->creatorLedger);
        $this->creatorLedger->releaseHeldToAvailable($first);

        $second = $this->seedPlatformOrder($creator, $this->creatorLedger, Carbon::now()->subDays(8));
        $query = BalanceQuery::for($creator->id, 'ETB', 1);
        $this->assertSame(95000, $this->creatorLedger->getBalances($query)['held']);
        $this->assertSame(95000, $this->creatorLedger->getBalances($query)['available']);

        $this->refundService->refundPlatformOrder(
            PlatformOrderRefundRequest::forOrder($first, 100000, 'Refund matured sale', $admin->id)
                ->withoutProviderCall()
        );

        $balances = $this->creatorLedger->getBalances($query);
        $this->assertSame(95000, $balances['held']);
        $this->assertSame(0, $balances['available']);
        $this->assertSame(1, app(MarketplaceReconciliationService::class)->releaseMaturedEscrow());
        $this->assertSame(95000, $this->creatorLedger->getWithdrawableBalance($query));
        $this->assertTrue(app(MarketplaceReconciliationService::class)->auditLedgerIntegrity()->isBalanced);
    }

    public function testRefundAfterPayoutDisbursementRoutesToDeficitReceivable(): void
    {
        $creator = $this->seedUser(new User(['id' => 5, 'email' => 'seller_disbursed@test.com', 'name' => 'Seller']));
        $admin = $this->seedUser(new User(['id' => 6, 'email' => 'admin_disbursed@test.com', 'name' => 'Admin']));
        $order = $this->seedPlatformOrder($creator, $this->creatorLedger);

        $this->creatorLedger->releaseHeldToAvailable($order);
        $this->disburseEarnings($creator, $this->creatorLedger, 95000);

        $request = PlatformOrderRefundRequest::forOrder($order, 100000, 'Dispute', $admin->id)->withoutProviderCall();
        $this->refundService->refundPlatformOrder($request);

        $balances = $this->creatorLedger->getBalances(BalanceQuery::for($creator->id, 'ETB', 1));
        $this->assertSame(95000, $balances['deficit']);
        $this->assertSame(0, $this->creatorLedger->getWithdrawableBalance(BalanceQuery::for($creator->id, 'ETB', 1)));

        $newPayout = PayoutRequest::query()->create([
            'workspace_id' => 1,
            'creator_id' => $creator->id,
            'amount_cents' => 5000,
            'status' => 'requested',
        ]);
        $this->expectException(InsufficientBalanceException::class);
        $this->creatorLedger->reserveForPayout($newPayout);
    }

    public function testEscrowMaturationAutomaticallySettlesCreatorDeficits(): void
    {
        $creator = $this->seedUser(new User(['id' => 7, 'email' => 'seller_recovery@test.com', 'name' => 'Seller']));
        $admin = $this->seedUser(new User(['id' => 8, 'email' => 'admin_recovery@test.com', 'name' => 'Admin']));

        $order1 = $this->seedPlatformOrder($creator, $this->creatorLedger);
        $this->creatorLedger->releaseHeldToAvailable($order1);
        $this->disburseEarnings($creator, $this->creatorLedger, 95000);

        $this->refundService->refundPlatformOrder(
            PlatformOrderRefundRequest::forOrder($order1, 100000, 'Chargeback', $admin->id)->withoutProviderCall()
        );
        $this->seedPlatformOrder($creator, $this->creatorLedger, Carbon::now()->subDays(8));

        $reconcile = app(MarketplaceReconciliationService::class);
        $this->assertSame(1, $reconcile->releaseMaturedEscrow());

        $balances = $this->creatorLedger->getBalances(BalanceQuery::for($creator->id, 'ETB', 1));
        $this->assertSame(0, $balances['deficit'] + $balances['available'] + $balances['held']);
        $this->assertTrue($reconcile->auditLedgerIntegrity()->isBalanced);
    }

    public function testDuplicateRefundCallIsStrictlyIdempotent(): void
    {
        $creator = $this->seedUser(new User(['id' => 9, 'email' => 'seller_idemp@test.com', 'name' => 'Seller']));
        $admin = $this->seedUser(new User(['id' => 10, 'email' => 'admin_idemp@test.com', 'name' => 'Admin']));
        $order = $this->seedPlatformOrder($creator, $this->creatorLedger);

        $request = PlatformOrderRefundRequest::forOrder($order, 100000, 'Duplicate', $admin->id)
            ->withExternalReference('ext_ref_12345')
            ->withoutProviderCall();

        $refund1 = $this->refundService->refundPlatformOrder($request);
        $refund2 = $this->refundService->refundPlatformOrder($request);

        $this->assertSame($refund1->id, $refund2->id);
        $this->assertSame(1, DigitalProductPaymentRefund::query()->where('external_reference', 'ext_ref_12345')->count());
        $this->assertSame(1, StorefrontJournalLine::query()->where('account_code', AccountCodes::PLATFORM_COMMISSION)->where('debit_cents', 5000)->count());
    }
}
