<?php

use App\Console\QueueRuntimePolicy;

it('uses Horizon only with the Redis queue connection', function () {
    expect(QueueRuntimePolicy::usesHorizon('redis'))->toBeTrue()
        ->and(QueueRuntimePolicy::usesHorizon('redis', 'bounded-cron'))->toBeFalse()
        ->and(QueueRuntimePolicy::usesHorizon('redis', 'unsupported'))->toBeTrue()
        ->and(QueueRuntimePolicy::usesHorizon('database'))->toBeFalse()
        ->and(QueueRuntimePolicy::usesHorizon('sync'))->toBeFalse();
});

it('accepts only the supported queue worker modes', function () {
    expect(QueueRuntimePolicy::supportsWorkerMode('horizon'))->toBeTrue()
        ->and(QueueRuntimePolicy::supportsWorkerMode('bounded-cron'))->toBeTrue()
        ->and(QueueRuntimePolicy::supportsWorkerMode('background-shell'))->toBeFalse();
});

it('requires Redis only when a selected queue, cache, or session driver uses it', function () {
    expect(QueueRuntimePolicy::requiresRedis('database', 'file', 'file'))->toBeFalse()
        ->and(QueueRuntimePolicy::requiresRedis('sync', 'file', 'file'))->toBeFalse()
        ->and(QueueRuntimePolicy::requiresRedis('redis', 'file', 'file'))->toBeTrue()
        ->and(QueueRuntimePolicy::requiresRedis('database', 'redis', 'file'))->toBeTrue()
        ->and(QueueRuntimePolicy::requiresRedis('database', 'file', 'redis'))->toBeTrue();
});
