<?php

namespace App\Console;

final class QueueRuntimePolicy
{
    public const WORKER_MODE_HORIZON = 'horizon';

    public const WORKER_MODE_BOUNDED_CRON = 'bounded-cron';

    public static function usesHorizon(string $queueDriver, string $workerMode = self::WORKER_MODE_HORIZON): bool
    {
        return $queueDriver === 'redis' && $workerMode !== self::WORKER_MODE_BOUNDED_CRON;
    }

    public static function supportsWorkerMode(string $workerMode): bool
    {
        return in_array($workerMode, [
            self::WORKER_MODE_HORIZON,
            self::WORKER_MODE_BOUNDED_CRON,
        ], true);
    }

    public static function requiresRedis(
        string $queueDriver,
        string $cacheDriver,
        string $sessionDriver,
    ): bool {
        return self::usesHorizon($queueDriver)
            || $cacheDriver === 'redis'
            || $sessionDriver === 'redis';
    }
}
