<?php

declare(strict_types=1);

use App\Storefront\ChapaPayoutService;
use App\Storefront\Models\PayoutRequest;
use App\Storefront\Models\StorefrontPayoutIntent;
use App\Storefront\PayoutRequestService;
use App\Storefront\Services\StorefrontPayoutProcessingService;
use Common\Settings\Settings;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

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
    config(['storefront.currency' => 'ETB', 'store.payout_hold_days' => 0]);
    $settings = Mockery::mock(Settings::class);
    $settings->shouldReceive('get')->andReturnUsing(static fn ($key, $default = null) => match ($key) {
        'kyc.enabled' => false,
        'marketplace.minimum_payout_cents' => 100,
        'marketplace.payout_hold_days' => 0,
        default => $default,
    });
    app()->instance(Settings::class, $settings);
    $calls = 0;
    $provider = Mockery::mock(ChapaPayoutService::class);
    $provider->shouldReceive('createTransfer')->andReturnUsing(static function (StorefrontPayoutIntent $intent) use (&$calls, $input): array {
        $calls++;
        if (DB::transactionLevel() !== 0 || $intent->status !== StorefrontPayoutIntent::STATUS_SUBMITTED) {
            throw new LogicException('Provider dispatch must follow the committed claim.');
        }
        if ($input['operation'] === 'uncertain') {
            throw new RuntimeException('Synthetic lost response.');
        }

        return ['status' => 'success', 'data' => ['tx_ref' => $intent->merchant_reference, 'chapa_transfer_id' => 'CT-synthetic-race'],
            '_linket_notification_mode' => 'test'];
    });
    $lockTable = $input['operation'] === 'request' ? 'users' : 'payout_requests';
    $announced = false;
    $connection->beforeExecuting(static function (string $sql) use (&$announced, $lockTable): void {
        if (!$announced && str_contains(strtolower($sql), 'for update') && str_contains($sql, $lockTable)) {
            $announced = true;
            fwrite(STDOUT, "attempting\n");
            fflush(STDOUT);
        }
    });
    fwrite(STDOUT, json_encode(['connection' => (int) DB::selectOne('SELECT CONNECTION_ID() AS id')->id], JSON_THROW_ON_ERROR)."\n");
    fflush(STDOUT);
    try {
        if ($input['operation'] === 'request') {
            $payout = app(PayoutRequestService::class)->create($input['creator_id'], $input['workspace_id'], 700, $input['account_id']);
            $result = ['outcome' => 'created', 'id' => $payout->id];
        } else {
            $processor = new StorefrontPayoutProcessingService(chapaPayoutService: $provider);
            $payout = PayoutRequest::query()->findOrFail($input['payout_id']);
            $intent = $processor->prepareIntent($payout);
            $result = ['outcome' => 'submitted', 'id' => $processor->submitPayout($intent)->id];
        }
    } catch (ValidationException $error) {
        $result = ['outcome' => 'rejected', 'fields' => array_keys($error->errors())];
    }
    fwrite(STDOUT, json_encode([...$result, 'provider_calls' => $calls], JSON_THROW_ON_ERROR)."\n");
} catch (Throwable $error) {
    fwrite(STDERR, get_class($error));
    exit(1);
}
