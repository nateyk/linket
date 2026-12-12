<?php

declare(strict_types=1);

use App\Entitlements\Entitlements;
use App\Models\User;
use App\Storefront\DigitalProductMutationService;
use Common\Settings\Settings;
use Common\Workspaces\ActiveWorkspace;
use Illuminate\Support\Facades\Auth;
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
        throw new RuntimeException('Unsafe test database.');
    }

    Http::preventStrayRequests();
    DB::statement('SET SESSION innodb_lock_wait_timeout = 10');
    $settings = Mockery::mock(Settings::class);
    $settings->shouldReceive('get')->andReturnUsing(static fn ($key, $default = null) => $key === 'billing.enable' ? false : $default);
    app()->instance(Settings::class, $settings);
    $digitalLimit = ($input['action'] ?? 'create') === 'publish' ? 2 : 1;
    $benefits = [
        'max_products' => $digitalLimit,
        'max_free_products' => $digitalLimit, 'max_paid_products' => $digitalLimit,
        'max_courses' => 1, 'course_creation_enabled' => true,
    ];
    config([
        'store.default_benefits' => $benefits,
        'storefront.default_benefits' => $benefits,
        'storefront.currency' => 'ETB',
        'store.max_draft_products' => 1,
    ]);

    $creator = User::query()->findOrFail($input['creator_id']);
    Auth::setUser($creator);
    ActiveWorkspace::clearCache();
    $expectedLimit = ($input['action'] ?? 'create') === 'publish' && $input['type'] !== 'course' ? 2 : 1;
    if (ActiveWorkspace::get()->id !== $input['workspace_id']
        || app(Entitlements::class)->limit($creator, $input['type'] === 'course' ? 'max_courses' : 'max_products') !== $expectedLimit) {
        throw new RuntimeException('Quota fixture is not configured.');
    }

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
        if (($input['action'] ?? 'create') === 'publish') {
            $product = DB::transaction(function () use ($creator, $input): \App\Storefront\Models\DigitalProduct {
                $quota = app(\App\Storefront\ProductQuota::class);
                $lockedCreator = $quota->lockCreator($creator->id);
                $product = \App\Storefront\Models\DigitalProduct::query()
                    ->lockForUpdate()
                    ->findOrFail($input['product_id']);
                $quota->assertTransitionAllowed($lockedCreator, $product, 'approved');
                $product->update(['status' => 'approved']);

                return $product;
            }, 3);
        } else {
            $product = app(DigitalProductMutationService::class)->create([
                'title' => 'Concurrent quota draft',
                'type' => $input['type'],
                'price_cents' => 100,
                'currency' => 'ETB',
            ], $creator, null);
        }
        $result = ['outcome' => 'created', 'id' => $product->id];
    } catch (HttpExceptionInterface $error) {
        if ($error->getStatusCode() !== 422) {
            throw $error;
        }
        $result = ['outcome' => 'rejected', 'status' => $error->getStatusCode(), 'message' => $error->getMessage()];
    }

    fwrite(STDOUT, json_encode($result, JSON_THROW_ON_ERROR)."\n");
} catch (Throwable $error) {
    fwrite(STDERR, get_class($error).': '.$error->getMessage());
    exit(1);
}
