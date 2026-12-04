<?php

declare(strict_types=1);

use App\Storefront\Ledger\CreatorLedgerService;
use App\Storefront\Models\PayoutRequest;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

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
    $payout = PayoutRequest::query()->findOrFail($input['payout_id']);
    $announced = false;
    $connection->beforeExecuting(static function (string $sql) use (&$announced): void {
        if (!$announced && str_contains(strtolower($sql), 'for update') && str_contains($sql, 'payout_requests')) {
            $announced = true;
            fwrite(STDOUT, "attempting\n");
            fflush(STDOUT);
        }
    });
    fwrite(STDOUT, json_encode(['connection' => (int) DB::selectOne('SELECT CONNECTION_ID() AS id')->id], JSON_THROW_ON_ERROR)."\n");
    fflush(STDOUT);
    $ledger = app(CreatorLedgerService::class);
    try {
        $entry = match ($input['event']) {
            'release' => $ledger->releasePayoutReservation($payout),
            'disburse' => $ledger->disbursePayout($payout),
            default => throw new RuntimeException('Unsupported synthetic operation.'),
        };
        $result = ['outcome' => 'posted', 'entry_id' => $entry->id];
    } catch (RuntimeException $error) {
        if ($error->getMessage() !== 'Withdrawal already has a conflicting terminal journal event.') {
            throw $error;
        }
        $result = ['outcome' => 'conflict'];
    }
    fwrite(STDOUT, json_encode($result, JSON_THROW_ON_ERROR)."\n");
} catch (Throwable $error) {
    fwrite(STDERR, get_class($error));
    exit(1);
}
