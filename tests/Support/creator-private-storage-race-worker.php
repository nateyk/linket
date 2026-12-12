<?php

declare(strict_types=1);

use App\Entitlements\CreatorPrivateStorage;
use App\Models\User;
use App\Storefront\ProductQuota;
use Common\Settings\Settings;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;

require dirname(__DIR__).'/bootstrap.php';
$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

try {
    $input = json_decode((string) fgets(STDIN), true, 512, JSON_THROW_ON_ERROR);
    $connection = DB::connection();
    if (!app()->environment('testing') || $connection->getDriverName() !== 'mysql'
        || !str_contains(strtolower($connection->getDatabaseName()), 'test')
        || $connection->getDatabaseName() !== $input['database']) {
        throw new RuntimeException('Unsafe private storage test database.');
    }

    Http::preventStrayRequests();
    DB::statement('SET SESSION innodb_lock_wait_timeout = 10');
    $backendId = 'private-storage-race-test';
    $backend = [[
        'id' => $backendId,
        'name' => 'Private storage concurrency test',
        'type' => 'local',
        'root' => storage_path('app/uploads/private-storage-concurrency-test'),
        'config' => [],
    ]];
    $types = [
        'digitalProductFiles' => ['backends' => [$backendId]],
        'courseVideos' => ['backends' => [$backendId]],
        'courseResources' => ['backends' => [$backendId]],
    ];
    $settings = Mockery::mock(Settings::class);
    $settings->shouldReceive('get')->andReturnUsing(static function ($key, $default = null) use ($backend, $types) {
        return match ($key) {
            'billing.enable' => false,
            'uploading.backends' => $backend,
            'uploading.types' => $types,
            default => $default,
        };
    });
    app()->instance(Settings::class, $settings);
    config([
        'store.default_benefits' => array_merge(config('store.default_benefits'), [
            'max_private_storage_bytes' => $input['limit'],
        ]),
    ]);

    $creator = User::query()->findOrFail($input['creator_id']);
    $announced = false;
    $connection->beforeExecuting(static function (string $sql) use (&$announced): void {
        if (!$announced && str_contains(strtolower($sql), 'for update') && str_contains($sql, 'users')) {
            $announced = true;
            fwrite(STDOUT, "attempting\n");
            fflush(STDOUT);
        }
    });

    fwrite(STDOUT, json_encode(['connection' => (int) DB::selectOne('SELECT CONNECTION_ID() AS id')->id], JSON_THROW_ON_ERROR)."\n");
    fflush(STDOUT);

    try {
        if (($input['action'] ?? 'reserve') === 'attach') {
            DB::transaction(function () use ($creator, $input): void {
                $lockedCreator = app(ProductQuota::class)->lockCreator($creator->id);
                $storage = app(CreatorPrivateStorage::class);
                $usageBeforeMutation = $storage->usageBytes($lockedCreator);
                DB::table('digital_product_files')->insert([
                    'digital_product_id' => $input['product_id'],
                    'file_entry_id' => $input['file_entry_id'],
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
                $storage->assertAttachmentWithinLimit($lockedCreator, $usageBeforeMutation);
            });
            $result = ['outcome' => 'attached'];
        } else {
            app(CreatorPrivateStorage::class)->reserve(
                new \App\Entitlements\PrivateStorageReservationData(
                    uploaderId: $creator->id,
                    workspaceId: (int) $input['workspace_id'],
                    uploadType: 'digitalProductFiles',
                    fileSize: (int) $input['size'],
                    storageKey: (string) Illuminate\Support\Str::uuid(),
                    backendId: $backendId,
                    strategy: 'test',
                ),
            );
            $result = ['outcome' => 'reserved'];
        }
    } catch (HttpExceptionInterface $exception) {
        if ($exception->getStatusCode() !== 422) {
            throw $exception;
        }
        $result = ['outcome' => 'rejected'];
    }

    fwrite(STDOUT, json_encode($result, JSON_THROW_ON_ERROR)."\n");
} catch (Throwable $exception) {
    fwrite(STDERR, get_class($exception).': '.$exception->getMessage());
    exit(1);
}
