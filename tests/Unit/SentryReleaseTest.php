<?php

use App\Support\SentryRelease;

it('prefers a valid artifact revision over an environment placeholder', function () {
    $path = tempnam(sys_get_temp_dir(), 'linket-release-');
    try {
        $sha = str_repeat('a', 40);
        file_put_contents($path, $sha . PHP_EOL);
        expect(SentryRelease::resolve($path, 'xx'))->toBe($sha);
        file_put_contents($path, 'not-a-sha');
        expect(SentryRelease::resolve($path, 'local'))->toBe('local');
    } finally {
        unlink($path);
    }

    expect(SentryRelease::resolve($path))->toBeNull();
});
