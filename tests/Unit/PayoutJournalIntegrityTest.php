<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Models\User;
use App\Storefront\Ledger\BalanceQuery;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Ledger\JournalPostingService;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontJournalEntry;
use PHPUnit\Framework\Attributes\TestWith;
use RuntimeException;
use Tests\TestCase;
use Tests\Unit\Support\MarketplaceTestDatabaseTrait;

final class PayoutJournalIntegrityTest extends TestCase
{
    use MarketplaceTestDatabaseTrait;

    private CreatorLedgerService $ledger;

    protected function setUp(): void
    {
        parent::setUp();
        config()->set('database.default', 'sqlite');
        config()->set('database.connections.sqlite.database', ':memory:');
        $this->createCoreTables();
        $this->createStorefrontTables();
        $this->createLedgerTables();
        $this->ledger = new CreatorLedgerService(new JournalPostingService());
    }

    protected function tearDown(): void
    {
        $this->dropAllTables();
        parent::tearDown();
    }

    private function withdrawal(): PayoutRequest
    {
        $creator = $this->seedUser(new User(['id' => 705, 'name' => 'Test Creator', 'email' => 'payout-test@example.test']));
        $order = $this->seedPlatformOrder($creator, $this->ledger);
        $this->ledger->releaseHeldToAvailable($order);

        return PayoutRequest::query()->create([
            'creator_id' => $creator->id, 'workspace_id' => 1,
            'currency' => 'ETB', 'amount_cents' => 50000, 'status' => 'processing',
        ]);
    }

    #[TestWith(['releasePayoutReservation', 'disbursePayout'])]
    #[TestWith(['disbursePayout', 'releasePayoutReservation'])]
    public function testTerminalEventsAreMutuallyExclusiveAndSameEventIsIdempotent(string $first, string $second): void
    {
        $payout = $this->withdrawal();
        $this->ledger->reserveForPayout($payout);
        $entry = $this->ledger->{$first}($payout);
        $this->assertSame($entry->id, $this->ledger->{$first}($payout)->id);

        $this->expectExceptionMessage('conflicting terminal journal event');
        try {
            $this->ledger->{$second}($payout);
        } finally {
            $this->assertSame(2, StorefrontJournalEntry::query()->where('source_type', 'payout')->where('source_id', $payout->id)->count());
            $this->assertSame(0, $this->ledger->getBalances(BalanceQuery::for($payout->creator_id, 'ETB'))['reserved']);
        }
    }

    #[TestWith(['releasePayoutReservation'])]
    #[TestWith(['disbursePayout'])]
    public function testTerminalPostingWithoutReservationFailsClosed(string $method): void
    {
        $payout = $this->withdrawal();

        $this->expectExceptionMessage('Withdrawal reservation is missing or inconsistent');
        try {
            $this->ledger->{$method}($payout);
        } finally {
            $this->assertSame(0, StorefrontJournalEntry::query()->where('source_type', 'payout')->where('source_id', $payout->id)->count());
        }
    }

    public function testChangedWithdrawalAmountCannotConsumeAnExistingReservation(): void
    {
        $payout = $this->withdrawal();
        $this->ledger->reserveForPayout($payout);
        $payout->update(['amount_cents' => 50001]);

        $this->expectExceptionMessage('Withdrawal reservation is missing or inconsistent');
        try {
            $this->ledger->disbursePayout($payout);
        } finally {
            $this->assertSame(1, StorefrontJournalEntry::query()->where('source_type', 'payout')->where('source_id', $payout->id)->count());
        }
    }
}
