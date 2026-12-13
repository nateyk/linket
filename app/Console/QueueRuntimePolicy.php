<?php

namespace App\Console;

final class QueueRuntimePolicy
{
    public static function usesHorizon(string $queueDriver): bool
    {
        return $queueDriver === 'redis';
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
