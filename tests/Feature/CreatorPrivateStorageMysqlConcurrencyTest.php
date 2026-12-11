<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use Common\Files\FileEntry;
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
    private ?int $productId = null;
    private ?int $fileEntryId = null;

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

    public function testAttachmentAndReservationShareTheCreatorsStorageLock(): void
    {
        config([
            'store.default_benefits' => array_merge(config('store.default_benefits'), [
                'max_private_storage_bytes' => 100,
            ]),
        ]);
        $product = DigitalProduct::query()->create([
            'workspace_id' => $this->workspace->id,
            'user_id' => $this->creator->id,
            'title' => 'Concurrent storage attachment',
            'price_cents' => 100,
            'currency' => 'ETB',
            'type' => 'digital',
        ]);
        $this->productId = $product->id;
        $file = FileEntry::query()->create([
            'name' => 'legacy.pdf',
            'file_name' => (string) \Illuminate\Support\Str::uuid(),
            'mime' => 'application/pdf',
            'extension' => 'pdf',
            'file_size' => 60,
            'type' => 'file',
            'public' => false,
            'upload_type' => 'legacyPrivateFiles',
            'workspace_id' => $this->workspace->id,
            'owner_id' => $this->creator->id,
        ]);
        $this->fileEntryId = $file->id;
        $shared = [
            'creator_id' => $this->creator->id,
            'workspace_id' => $this->workspace->id,
            'limit' => 100,
            'size' => 60,
        ];
        $workers = new ConcurrentPayoutWorkers('tests/Support/creator-private-storage-race-worker.php');

        $results = $workers->run('users', $this->creator->id, [
            [...$shared, 'action' => 'reserve', 'database' => DB::connection()->getDatabaseName()],
            [...$shared, 'action' => 'attach', 'database' => DB::connection()->getDatabaseName(), 'product_id' => $product->id, 'file_entry_id' => $file->id],
        ]);

        $outcomes = array_column($results, 'outcome');
        $this->assertSame(1, count(array_filter($outcomes, static fn (string $outcome): bool => $outcome === 'rejected')));
        $this->assertSame(1, count(array_filter($outcomes, static fn (string $outcome): bool => in_array($outcome, ['reserved', 'attached'], true))));
        $attached = DB::table('digital_product_files')
            ->where('digital_product_id', $product->id)
            ->where('file_entry_id', $file->id)
            ->exists();
        $reserved = DB::table('creator_private_storage_reservations')
            ->where('creator_id', $this->creator->id)
            ->sum('file_size');
        $this->assertNotSame($attached, $reserved > 0);
    }

    protected function tearDown(): void
    {
        if ($this->creator) {
            $creatorId = $this->creator->id;
            DB::table('creator_private_storage_reservations')->where('creator_id', $creatorId)->delete();
            if ($this->productId !== null) {
                DB::table('digital_products')->where('id', $this->productId)->delete();
            }
            if ($this->fileEntryId !== null) {
                DB::table('file_entries')->where('id', $this->fileEntryId)->delete();
            }
            DB::table('workspace_user')->where('user_id', $creatorId)->delete();
            $this->workspace?->delete();
            $this->creator->forceDelete();
        }
        parent::tearDown();
    }
}
