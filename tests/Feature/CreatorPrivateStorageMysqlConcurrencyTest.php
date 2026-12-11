<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\Support\ConcurrentPayoutWorkers;
use Tests\TestCase;

final class CreatorPrivateStorageMysqlConcurrencyTest extends TestCase
{
    private ?User $creator = null;
    private ?Workspace $workspace = null;

    protected function setUp(): void
    {
        parent::setUp();
        $connection = DB::connection();
        $this->assertTrue(app()->environment('testing'));
        if ($connection->getDriverName() !== 'mysql' || !function_exists('proc_open')) {
            if (getenv('CI') === 'true') {
                $this->fail('CI requires independent MySQL private storage workers.');
            }
            $this->markTestSkipped('Requires MySQL and proc_open.');
        }
        $this->assertStringContainsString('test', strtolower($connection->getDatabaseName()));
        $this->assertSame(0, DB::transactionLevel());
        Http::preventStrayRequests();
        $this->creator = User::factory()->create(['email_verified_at' => now()]);
        $this->workspace = $this->creator->workspaces()->where('is_personal', true)->first()
            ?? (new CreateWorkspace())->createPersonalWorkspace($this->creator);
    }

    public function testConcurrentReservationsCannotExceedTheCreatorsRemainingBytes(): void
    {
        $input = [
            'creator_id' => $this->creator->id,
            'workspace_id' => $this->workspace->id,
            'database' => DB::connection()->getDatabaseName(),
            'limit' => 100,
            'size' => 60,
        ];
        $workers = new ConcurrentPayoutWorkers('tests/Support/creator-private-storage-race-worker.php');
        $results = $workers->run('users', $this->creator->id, [$input, $input]);

        $this->assertEqualsCanonicalizing(['reserved', 'rejected'], array_column($results, 'outcome'));
        $this->assertSame(60, (int) DB::table('creator_private_storage_reservations')
            ->where('creator_id', $this->creator->id)
            ->sum('file_size'));
    }

    protected function tearDown(): void
    {
        if ($this->creator) {
            $creatorId = $this->creator->id;
            DB::table('creator_private_storage_reservations')->where('creator_id', $creatorId)->delete();
            DB::table('workspace_user')->where('user_id', $creatorId)->delete();
            $this->workspace?->delete();
            $this->creator->forceDelete();
        }
        parent::tearDown();
    }
}
