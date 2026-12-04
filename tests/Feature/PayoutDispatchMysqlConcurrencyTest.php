<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\DigitalProductFinance;
use App\Storefront\Ledger\AccountCodes;
use App\Storefront\Ledger\BalanceQuery;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Ledger\JournalEntryData;
use App\Storefront\Ledger\JournalLineData;
use App\Storefront\Ledger\JournalPostingService;
use App\Storefront\Models\DigitalProductPayoutMethod;
use App\Storefront\Models\DigitalProductWithdrawalMethod;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontJournalEntry;
use App\Storefront\Models\StorefrontPayoutIntent;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\Support\ConcurrentPayoutWorkers;
use Tests\TestCase;

final class PayoutDispatchMysqlConcurrencyTest extends TestCase
{
    private ?User $creator = null;
    private ?Workspace $workspace = null;
    private ?DigitalProductWithdrawalMethod $method = null;

    protected function setUp(): void
    {
        parent::setUp();
        $connection = DB::connection();
        $this->assertTrue(app()->environment('testing'));
        if ($connection->getDriverName() !== 'mysql' || !function_exists('proc_open')) {
            if (getenv('CI') === 'true') {
                $this->fail('CI requires independent MySQL payout workers.');
            }
            $this->markTestSkipped('Requires MySQL and proc_open.');
        }
        $this->assertStringContainsString('test', strtolower($connection->getDatabaseName()));
        $this->assertSame(0, DB::transactionLevel());
        Http::preventStrayRequests();
        config(['storefront.currency' => 'ETB']);
        $this->creator = User::factory()->create();
        $this->workspace = (new CreateWorkspace())->createPersonalWorkspace($this->creator);
        $this->fund();
    }

    public function testConcurrentRequestsForOneCreatorReserveOnlyOnce(): void
    {
        $first = $this->account();
        $second = $this->account();
        $operation = ['operation' => 'request', 'creator_id' => $this->creator->id,
            'workspace_id' => $this->workspace->id];
        $results = (new ConcurrentPayoutWorkers())->run('users', $this->creator->id, [
            [...$operation, 'account_id' => $first->id],
            [...$operation, 'account_id' => $second->id],
        ]);

        $this->assertEqualsCanonicalizing(['created', 'rejected'], array_column($results, 'outcome'));
        $this->assertSame(0, array_sum(array_column($results, 'provider_calls')));
        $payout = PayoutRequest::query()->where('creator_id', $this->creator->id)->sole();
        $this->assertSame('requested', $payout->status);
        $this->assertSame(700, $payout->amount_cents);
        $this->assertSame(1, StorefrontJournalEntry::query()->where('source_type', 'payout')
            ->where('source_id', $payout->id)->where('event_type', 'withdrawal_reserved')->count());
        $this->assertSame(1, DB::table('digital_product_earnings_ledger')->where('payout_request_id', $payout->id)
            ->where('entry_type', 'payout_reserved')->count());
        $this->assertBalances(300, 700);
    }

    #[TestWith(['submit', 'provider_pending'])]
    #[TestWith(['uncertain', 'submitted'])]
    public function testConcurrentPreparationAndDispatchUseOneReferenceAndOneProviderCall(string $operation, string $expected): void
    {
        $payout = PayoutRequest::query()->create([
            'creator_id' => $this->creator->id, 'workspace_id' => $this->workspace->id,
            'amount_cents' => 700, 'currency' => 'ETB', 'status' => 'processing',
            'payout_destination' => '1234567890',
        ]);
        app(CreatorLedgerService::class)->reserveForPayout($payout);
        $input = ['operation' => $operation, 'payout_id' => $payout->id];
        $results = (new ConcurrentPayoutWorkers())->run('payout_requests', $payout->id, [$input, $input]);

        $this->assertSame(['submitted', 'submitted'], array_column($results, 'outcome'));
        $this->assertSame(1, array_sum(array_column($results, 'provider_calls')));
        $intent = $payout->payoutIntents()->sole();
        $this->assertSame([$intent->id, $intent->id], array_column($results, 'id'));
        $this->assertSame(1, $intent->attempts);
        $this->assertSame($expected, $intent->status);
        $this->assertSame('processing', $payout->fresh()->status);
        $this->assertSame(1, DB::table('storefront_payout_verification_events')
            ->where('payout_intent_id', $intent->id)->where('source', 'submission')->where('outcome', 'started')->count());
        $this->assertSame(['withdrawal_reserved'], StorefrontJournalEntry::query()->where('source_type', 'payout')
            ->where('source_id', $payout->id)->pluck('event_type')->all());
        $this->assertBalances(300, 700);
    }

    private function fund(): void
    {
        $context = ['creator_id' => $this->creator->id, 'workspace_id' => $this->workspace->id];
        app(DigitalProductFinance::class)->record($this->workspace->id, $this->creator->id,
            'race-funding:'.$this->creator->id, 'sale', 1000, 'ETB', ['available_at' => now()]);
        app(JournalPostingService::class)->post(new JournalEntryData('test_funding', $this->creator->id, 'dispatch_race', 'ETB', $context), [
            new JournalLineData(AccountCodes::PLATFORM_CHAPA_CLEARING, 1000, 0, 'ETB', $context),
            new JournalLineData(AccountCodes::CREATOR_AVAILABLE, 0, 1000, 'ETB', $context),
        ]);
    }

    private function account(): DigitalProductPayoutMethod
    {
        $this->method ??= DigitalProductWithdrawalMethod::query()->create([
            'name' => 'Synthetic race bank', 'code' => 'race_'.Str::random(12),
            'destination_label' => 'Account', 'minimum_amount_cents' => 100,
            'is_active' => true, 'position' => 1,
        ]);

        return DigitalProductPayoutMethod::query()->create([
            'creator_id' => $this->creator->id, 'workspace_id' => $this->workspace->id,
            'withdrawal_method_id' => $this->method->id, 'type' => $this->method->code,
            'bank_code' => 'cbe', 'status' => 'active', 'is_active' => true,
            'approved_at' => now(), 'approved_by' => $this->creator->id,
            'account_holder' => 'Synthetic Creator', 'destination' => '123'.random_int(1000000, 9999999),
            'display_label' => 'Synthetic account',
        ]);
    }

    private function assertBalances(int $available, int $reserved): void
    {
        $balances = app(CreatorLedgerService::class)->getBalances(BalanceQuery::for($this->creator->id, 'ETB', $this->workspace->id));
        $this->assertSame($available, $balances['available']);
        $this->assertSame($reserved, $balances['reserved']);
    }

    protected function tearDown(): void
    {
        if ($this->creator) {
            $this->cleanupFixture();
        }
        parent::tearDown();
    }

    private function cleanupFixture(): void
    {
        $id = $this->creator->id;
        $payouts = PayoutRequest::query()->where('creator_id', $id)->pluck('id');
        $intents = StorefrontPayoutIntent::query()->whereIn('payout_request_id', $payouts)->pluck('id');
        DB::table('storefront_payout_verification_events')->whereIn('payout_intent_id', $intents)->delete();
        DB::table('notification_outbox')->whereIn('aggregate_id', $payouts)
            ->whereIn('event_type', ['withdrawal.requested', 'withdrawal.pending', 'withdrawal.uncertain',
                'admin.withdrawal_requested', 'admin.withdrawal_uncertain'])->delete();
        StorefrontJournalEntry::query()->where('creator_id', $id)->delete();
        DB::table('digital_product_earnings_ledger')->where('creator_id', $id)->delete();
        StorefrontPayoutIntent::query()->whereIn('id', $intents)->delete();
        PayoutRequest::query()->whereIn('id', $payouts)->delete();
        DigitalProductPayoutMethod::query()->where('creator_id', $id)->delete();
        $this->method?->delete();
        DB::table('workspace_user')->where('user_id', $id)->delete();
        $this->workspace?->delete();
        $this->creator->forceDelete();
    }
}
