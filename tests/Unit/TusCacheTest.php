<?php

namespace Tests\Unit;

use Common\Files\Tus\TusCache;
use Illuminate\Support\Str;
use Tests\TestCase;

class TusCacheTest extends TestCase
{
    public function testMergingExpiredUploadDoesNotResurrectItsCacheEntry(): void
    {
        config(['cache.default' => 'file']);
        $uploadKey = (string) Str::uuid();
        $cacheKey = "tus:$uploadKey";
        cache()->put($cacheKey, [
            'expires_at' => now()->subMinute()->toRfc7231String(),
            'offset' => 1,
        ], now()->addHour());

        $this->assertFalse(app(TusCache::class)->merge($uploadKey, ['offset' => 2]));
        $this->assertSame(1, cache()->get($cacheKey)['offset']);

        cache()->forget($cacheKey);
    }
}
