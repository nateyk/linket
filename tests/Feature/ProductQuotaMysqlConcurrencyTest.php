<?php

declare(strict_types=1);

namespace Tests\Feature;

use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\ProductQuota;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use LogicException;
use PHPUnit\Framework\Attributes\TestWith;
use Tests\Support\ConcurrentPayoutWorkers;
use Tests\TestCase;

final class ProductQuotaMysqlConcurrencyTest extends TestCase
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
                $this->fail('CI requires independent MySQL quota workers.');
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

    #[TestWith(['digital'])]
    #[TestWith(['course'])]
    public function testOnlyOneConcurrentMutationConsumesLastSlot(string $type): void
    {
        $input = ['creator_id' => $this->creator->id, 'workspace_id' => $this->workspace->id, 'type' => $type];
        $workers = new ConcurrentPayoutWorkers('tests/Support/product-quota-race-worker.php');
        $results = $workers->run('users', $this->creator->id, [$input, $input]);

        $this->assertEqualsCanonicalizing(['created', 'rejected'], array_column($results, 'outcome'));
        $rejected = collect($results)->firstWhere('outcome', 'rejected');
        $this->assertSame(422, $rejected['status']);
        $this->assertStringContainsString('limit of 1', $rejected['message']);

        $product = DigitalProduct::query()->where('user_id', $this->creator->id)->sole();
        $this->assertSame($type, $product->type);
        $this->assertSame('draft', $product->status);
        $this->assertSame(1, $product->reviewEvents()->count());
        $this->assertSame($type === 'course', $product->course()->exists());
    }

    public function testQuotaLockRequiresTransaction(): void
    {
        $this->expectException(LogicException::class);
        app(ProductQuota::class)->lockCreator($this->creator->id);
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
        $products = DigitalProduct::withTrashed()->where('user_id', $id)->get();
        $ids = $products->pluck('id');
        DB::table('digital_product_review_events')->whereIn('digital_product_id', $ids)->delete();
        DB::table('courses')->whereIn('digital_product_id', $ids)->delete();
        $products->each(fn (DigitalProduct $product) => $product->forceDelete());
        DB::table('workspace_user')->where('user_id', $id)->delete();
        $this->workspace?->delete();
        $this->creator->forceDelete();
    }
}
