<?php

namespace Tests\Feature;

use App\Entitlements\CreatorPrivateStorage;
use App\Courses\Models\Chapter;
use App\Courses\Models\Course;
use App\Courses\Models\Lesson;
use App\Models\User;
use App\Storefront\Models\DigitalProduct;
use App\Storefront\DigitalProductMutationService;
use Common\Files\FileEntry;
use Common\Files\Tus\TusCache;
use Common\Files\Uploads\Uploads;
use Common\Workspaces\Actions\CreateWorkspace;
use Common\Workspaces\ActiveWorkspace;
use Common\Workspaces\Models\Workspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Filesystem\FilesystemAdapter;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use LogicException;
use Mockery;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Tests\Feature\Support\CreatorPrivateStorageTestCase;

class CreatorPrivateStorageTest extends CreatorPrivateStorageTestCase
{
    public function testFreeCreatorSharesOneGigabyteAcrossDigitalAndCourseFiles(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(1073741824);
        $this->createFile($creator, $workspace, ['upload_type' => 'linkImages', 'file_size' => 3221225472, 'public' => true]);

        $digitalFile = $this->commitFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 536870912]);
        $courseResource = $this->commitFile($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 536870912]);

        $this->assertSame(1073741824, (int) DB::table('file_entries')
            ->whereIn('id', [$digitalFile->id, $courseResource->id])
            ->sum('file_size'));

        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseVideos', 'file_size' => 1]);
        $this->assertDatabaseCount('creator_private_storage_reservations', 0);
    }

    public function testProCreatorCanUseTwentyGigabytesAcrossDigitalAndCourseFiles(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(21474836480);

        $digitalFile = $this->commitFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 11811160064]);
        $courseVideo = $this->commitFile($creator, $workspace, ['upload_type' => 'courseVideos', 'file_size' => 9663676416]);

        $this->assertSame(21474836480, (int) DB::table('file_entries')
            ->whereIn('id', [$digitalFile->id, $courseVideo->id])
            ->sum('file_size'));

        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 1]);
    }

    public function testCreatorUsageReportsCombinedPrivateStorageAndConfiguredLimits(): void
    {
        settings()->set('billing.enable', false);
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $this->createFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 60]);
        $this->createFile($creator, $workspace, ['upload_type' => 'courseVideos', 'file_size' => 30]);
        $this->createFile($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 20]);
        $this->createFile($creator, $workspace, ['upload_type' => 'linkImages', 'file_size' => 5000, 'public' => true]);
        $this->actingAs($creator);
        ActiveWorkspace::clearCache();

        $this->stateful()->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.storage.used', 110)
            ->assertJsonPath('data.storage.total', 100);

        config(['store.default_benefits.max_private_storage_bytes' => 0]);
        $this->stateful()->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.storage.used', 110)
            ->assertJsonPath('data.storage.total', 0);

        config([
            'store.default_benefits.max_private_storage_bytes' => null,
            'store.default_benefits.max_upload_bytes' => 100,
        ]);
        $this->stateful()->getJson('/api/v1/usage')->assertOk()
            ->assertJsonPath('data.storage.used', 110)
            ->assertJsonPath('data.storage.total', null);
    }

    public function testReplacingProductFilesRetainsSoldBytesAndPhysicalDeletionFreesSpace(): void
    {
        [$creator, $workspace] = $this->creatorWithLimit(100);
        $original = $this->commitFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 70]);
        $product = DigitalProduct::query()->create([
            'workspace_id' => $workspace->id,
            'user_id' => $creator->id,
            'title' => 'Storage test product',
            'price_cents' => 100,
            'currency' => 'ETB',
            'type' => 'digital',
        ]);
        $product->files()->attach($original->id);
        $orderId = DB::table('storefront_orders')->insertGetId([
            'uuid' => (string) Str::uuid(),
            'digital_product_id' => $product->id,
            'creator_id' => $creator->id,
            'currency' => 'ETB',
            'gross_amount_cents' => 100,
            'commission_bps' => 0,
            'platform_fee_cents' => 0,
            'creator_earnings_cents' => 100,
            'status' => 'paid',
            'created_at' => now(),
            'updated_at' => now(),
        ]);
        DB::table('download_entitlements')->insert([
            'token' => (string) Str::uuid(),
            'storefront_order_id' => $orderId,
            'file_entry_id' => $original->id,
            'expires_at' => now()->addDay(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $replacement = $this->commitFile($creator, $workspace, ['upload_type' => 'digitalProductFiles', 'file_size' => 30]);
        $product->files()->sync([$replacement->id]);

        $this->assertDatabaseHas('download_entitlements', ['file_entry_id' => $original->id]);
        $this->assertModelExists($original);
        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 1]);

        $replacement->delete();
        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseResources', 'file_size' => 1]);
        config(['store.default_benefits.max_private_storage_bytes' => 50]);
        $replacement->forceDelete();

        $this->assertStorageRejected($creator, $workspace, ['upload_type' => 'courseVideos', 'file_size' => 1]);
    }

}
