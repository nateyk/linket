<?php

declare(strict_types=1);

namespace Tests\Unit;

use PHPUnit\Framework\TestCase;
use Predis\Cluster\StrategyInterface;
use Predis\Command\CommandInterface;
use Predis\Command\Redis\SET;
use Predis\Connection\Cluster\ClusterInterface;
use Predis\Connection\NodeConnectionInterface;
use Predis\Response\Error;
use Predis\Response\Status;
use Predis\Transaction\MultiExecState;
use Predis\Transaction\Strategy\ClusterConnectionStrategy;

final class PredisClusterTransactionSecurityTest extends TestCase
{
    public function test_rejected_cluster_transaction_discards_pending_state(): void
    {
        $this->assertTransactionCleanup(new Status('OK'), false);
    }

    public function test_failed_cleanup_disconnects_the_affected_node(): void
    {
        $this->assertTransactionCleanup(new Error('ERR cleanup rejected'), true);
    }

    private function assertTransactionCleanup(Status|Error $cleanup, bool $disconnect): void
    {
        $node = $this->createMock(NodeConnectionInterface::class);
        $cluster = $this->createMock(ClusterInterface::class);
        $routing = $this->createMock(StrategyInterface::class);
        $routing->method('getSlot')->willReturn(123);
        $cluster->method('getClusterStrategy')->willReturn($routing);
        $cluster->expects($this->once())->method('getConnectionByCommand')->willReturn($node);
        $cluster->expects($this->once())->method('executeCommand')
            ->willReturnCallback(fn (CommandInterface $command) => $node->executeCommand($command));

        $rejection = new Error('OOM command not allowed');
        $commands = [];
        $node->expects($this->exactly(3))->method('executeCommand')
            ->willReturnCallback(function (CommandInterface $command) use (&$commands, $cleanup, $rejection) {
                $commands[] = $command->getId();
                $this->assertSame(123, $command->getSlot());

                return match ($command->getId()) {
                    'MULTI' => new Status('OK'),
                    'SET' => $rejection,
                    'DISCARD' => $cleanup,
                    default => $this->fail('Unexpected transaction command'),
                };
            });
        $node->expects($disconnect ? $this->once() : $this->never())->method('disconnect');

        $transaction = new ClusterConnectionStrategy($cluster, new MultiExecState());
        $transaction->initializeTransaction();
        $command = new SET();
        $command->setArguments(['{security-test}key', 'value']);
        $transaction->executeCommand($command);

        $this->assertSame($rejection, $transaction->executeTransaction());
        $this->assertSame(['MULTI', 'SET', 'DISCARD'], $commands);
    }
}
