<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\Ledger\AccountCodes;
use App\Storefront\Ledger\BalanceQuery;
use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Ledger\JournalEntryData;
use App\Storefront\Ledger\JournalLineData;
use App\Storefront\Ledger\JournalPostingService;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontJournalEntry;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\TestCase;

final class PayoutJournalMysqlConcurrencyTest extends TestCase
{
    #[TestWith(['release', 'conflict'])]
    #[TestWith(['disburse', 'posted'])]
    public function testConcurrentTerminalPostsAreSerialized(string $competingEvent, string $expected): void
    {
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

        $creator = User::factory()->create();
        $workspace = null;
        try {
            $workspace = Workspace::query()->where('owner_id', $creator->id)->where('is_personal', true)->first()
                ?? (new CreateWorkspace())->createPersonalWorkspace($creator);
            $payout = $this->fundAndReserve($creator, (int) $workspace->id);
            $result = $this->race($payout, $competingEvent);
            $this->assertSame($expected, $result['outcome']);
            if ($expected === 'posted') {
                $this->assertSame($result['parent_entry_id'], $result['entry_id']);
            }

            $events = StorefrontJournalEntry::query()->where('source_type', 'payout')
                ->where('source_id', $payout->id)->pluck('event_type')->all();
            $this->assertEqualsCanonicalizing(['withdrawal_reserved', 'withdrawal_disbursed'], $events);
            $balances = app(CreatorLedgerService::class)->getBalances(BalanceQuery::for($creator->id, 'ETB', $workspace->id));
            $this->assertSame(0, $balances['reserved']);
            $this->assertSame(500, $balances['available']);
        } finally {
            // Remove only the committed synthetic fixture; journal lines cascade.
            StorefrontJournalEntry::query()->where('creator_id', $creator->id)->delete();
            PayoutRequest::query()->where('creator_id', $creator->id)->delete();
            DB::table('workspace_user')->where('user_id', $creator->id)->delete();
            if ($workspace) {
                $workspace->delete();
            }
            $creator->forceDelete();
        }
    }

    private function fundAndReserve(User $creator, int $workspaceId): PayoutRequest
    {
        $context = ['creator_id' => $creator->id, 'workspace_id' => $workspaceId];
        app(JournalPostingService::class)->post(new JournalEntryData('test_funding', $creator->id, 'payout_race', 'ETB', $context), [
            new JournalLineData(AccountCodes::PLATFORM_CHAPA_CLEARING, 1000, 0, 'ETB', $context),
            new JournalLineData(AccountCodes::CREATOR_AVAILABLE, 0, 1000, 'ETB', $context),
        ]);
        $payout = PayoutRequest::query()->create([
            ...$context, 'amount_cents' => 500, 'currency' => 'ETB', 'status' => 'processing',
        ]);
        app(CreatorLedgerService::class)->reserveForPayout($payout);

        return $payout;
    }

    private function race(PayoutRequest $payout, string $competingEvent): array
    {
        $worker = null;
        $pipes = [];
        DB::beginTransaction();
        try {
            PayoutRequest::query()->whereKey($payout->id)->lockForUpdate()->firstOrFail();
            $worker = proc_open([PHP_BINARY, base_path('tests/Support/payout-journal-race-worker.php')],
                [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes, base_path());
            $this->assertIsResource($worker);
            stream_set_timeout($pipes[1], 15);
            fwrite($pipes[0], json_encode([
                'database' => DB::connection()->getDatabaseName(),
                'payout_id' => $payout->id, 'event' => $competingEvent,
            ], JSON_THROW_ON_ERROR)."\n");
            fclose($pipes[0]);
            $this->assertStringStartsWith('Batch 0 guard:', (string) fgets($pipes[1]));
            $ready = json_decode((string) fgets($pipes[1]), true, 512, JSON_THROW_ON_ERROR);
            $this->assertNotSame((int) DB::selectOne('SELECT CONNECTION_ID() AS id')->id, $ready['connection']);
            $this->assertSame('attempting', trim((string) fgets($pipes[1])));
            $read = [$pipes[1]];
            $write = $except = null;
            $this->assertSame(0, stream_select($read, $write, $except, 0, 200000), 'Worker must wait for the locked withdrawal.');
            $entry = app(CreatorLedgerService::class)->disbursePayout($payout);
            DB::commit();
            $result = json_decode((string) fgets($pipes[1]), true, 512, JSON_THROW_ON_ERROR);
            $this->assertSame('', stream_get_contents($pipes[2]));
            fclose($pipes[1]);
            fclose($pipes[2]);
            $this->assertSame(0, proc_close($worker));
            return [...$result, 'parent_entry_id' => $entry->id];
        } finally {
            if (DB::transactionLevel() > 0) {
                DB::rollBack();
            }
            if (is_resource($worker)) {
                proc_terminate($worker);
            }
            foreach ($pipes as $pipe) {
                if (is_resource($pipe)) {
                    fclose($pipe);
                }
            }
            if (is_resource($worker)) {
                proc_close($worker);
            }
        }
    }
}
