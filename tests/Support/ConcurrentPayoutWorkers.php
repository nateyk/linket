<?php

declare(strict_types=1);

namespace Tests\Support;

use Illuminate\Support\Facades\DB;
use RuntimeException;

final class ConcurrentPayoutWorkers
{
    public function __construct(private readonly string $worker = 'tests/Support/payout-dispatch-race-worker.php') {}

    public function run(string $table, int $id, array $operations): array
    {
        $workers = [];
        DB::beginTransaction();
        try {
            DB::table($table)->where('id', $id)->lockForUpdate()->firstOrFail();
            foreach ($operations as $operation) {
                $workers[] = $this->start($operation);
            }
            $this->awaitIndependentConnections($workers);
            $this->assertWorkersBlocked($workers);
            DB::commit();

            return $this->collectResults($workers);
        } finally {
            $this->cleanup($workers);
        }
    }

    private function awaitIndependentConnections(array $workers): void
    {
        $connections = [(int) DB::selectOne('SELECT CONNECTION_ID() AS id')->id];
        foreach ($workers as [, $pipes]) {
            $this->expectLine($pipes[1], 'Batch 0 guard:', true);
            $ready = $this->readResult($pipes[1]);
            $connections[] = $ready['connection'];
            $this->expectLine($pipes[1], 'attempting');
        }
        if (count(array_unique($connections)) !== count($connections)) {
            throw new RuntimeException('Workers must use independent MySQL sessions.');
        }
    }

    private function collectResults(array &$workers): array
    {
        $results = [];
        foreach ($workers as $index => [$process, $pipes]) {
            $results[] = $this->readResult($pipes[1]);
            stream_set_timeout($pipes[2], 15);
            $error = stream_get_contents($pipes[2]);
            $this->closePipes($pipes);
            $exit = proc_close($process);
            unset($workers[$index]);
            if ($exit !== 0 || $error !== '') {
                throw new RuntimeException('Independent MySQL worker failed.');
            }
        }

        return $results;
    }

    private function cleanup(array $workers): void
    {
        if (DB::transactionLevel() > 0) {
            DB::rollBack();
        }
        foreach ($workers as [$process, $pipes]) {
            $this->closePipes($pipes);
            proc_terminate($process);
            proc_close($process);
        }
    }

    private function closePipes(array $pipes): void
    {
        foreach ($pipes as $pipe) {
            if (is_resource($pipe)) {
                fclose($pipe);
            }
        }
    }

    private function start(array $operation): array
    {
        $process = proc_open([PHP_BINARY, base_path($this->worker)],
            [['pipe', 'r'], ['pipe', 'w'], ['pipe', 'w']], $pipes, base_path());
        if (!is_resource($process)) {
            throw new RuntimeException('Cannot start independent MySQL worker.');
        }
        stream_set_timeout($pipes[1], 15);
        fwrite($pipes[0], json_encode(['database' => DB::connection()->getDatabaseName(), ...$operation], JSON_THROW_ON_ERROR)."\n");
        fclose($pipes[0]);

        return [$process, $pipes];
    }

    private function expectLine($pipe, string $expected, bool $prefix = false): void
    {
        $line = trim((string) fgets($pipe));
        $matches = $prefix ? str_starts_with($line, $expected) : $line === $expected;
        if (!$matches) {
            throw new RuntimeException('MySQL worker did not reach the expected lock boundary.');
        }
    }

    private function assertWorkersBlocked(array $workers): void
    {
        $read = array_map(static fn ($worker) => $worker[1][1], $workers);
        $write = $except = null;
        if (stream_select($read, $write, $except, 0, 200000) !== 0) {
            throw new RuntimeException('A competing operation finished before the lock was released.');
        }
    }

    private function readResult($pipe): array
    {
        $line = fgets($pipe);
        if ($line === false) {
            throw new RuntimeException('Payout worker exited or timed out without a result.');
        }

        return json_decode($line, true, 512, JSON_THROW_ON_ERROR);
    }
}
