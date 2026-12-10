<?php

use App\Analytics\Services\GeoIpDatabaseUpdater;

it('keeps the existing GeoIP database when the staged file is invalid', function () {
    $path = tempnam(sys_get_temp_dir(), 'linket-mmdb-');
    file_put_contents($path, 'previous database');

    $updater = new class extends GeoIpDatabaseUpdater {
        protected function download(array $config): void
        {
            file_put_contents($config['database_path'], 'invalid database');
        }
    };

    try {
        expect(fn () => $updater->update(['database_path' => $path]))->toThrow(\MaxMind\Db\Reader\InvalidDatabaseException::class);
        expect(file_get_contents($path))->toBe('previous database');
    } finally {
        unlink($path);
    }
});

it('publishes a validated staged database only after validation', function () {
    $path = tempnam(sys_get_temp_dir(), 'linket-mmdb-');
    file_put_contents($path, 'previous database');

    $updater = new class extends GeoIpDatabaseUpdater {
        protected function download(array $config): void
        {
            file_put_contents($config['database_path'], 'replacement');
        }

        protected function validate(string $path): void
        {
            if (file_get_contents($path) !== 'replacement') {
                throw new RuntimeException('Unexpected contents');
            }
        }
    };

    try {
        $updater->update(['database_path' => $path]);
        expect(file_get_contents($path))->toBe('replacement');
    } finally {
        unlink($path);
    }
});
