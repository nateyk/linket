<?php

declare(strict_types=1);

use App\Entitlements\CreatorPrivateStorage;
use App\Models\User;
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
    $settings = Mockery::mock(Settings::class);
    $settings->shouldReceive('get')->andReturnUsing(static fn ($key, $default = null) => $key === 'billing.enable' ? false : $default);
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

    fwrite(STDOUT, "Batch 0 guard: creator row lock\n");
    fwrite(STDOUT, json_encode(['connection' => (int) DB::selectOne('SELECT CONNECTION_ID() AS id')->id], JSON_THROW_ON_ERROR)."\n");
    fflush(STDOUT);

    try {
        app(CreatorPrivateStorage::class)->reserve(
            $creator->id,
            (int) $input['workspace_id'],
            'digitalProductFiles',
            (int) $input['size'],
            (string) Illuminate\Support\Str::uuid(),
            null,
            'test',
        );
        $result = ['outcome' => 'reserved'];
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
