<?php

namespace App\Analytics\Services;

use GeoIp2\Database\Reader;
use RuntimeException;
use Torann\GeoIP\Services\MaxMindDatabase;

class GeoIpDatabaseUpdater
{
    public function update(array $config): void
    {
        $path = $config['database_path'];
        $temporary = tempnam(dirname($path), '.geoip-');
        if ($temporary === false) {
            throw new RuntimeException('Unable to create staged GeoIP database.');
        }

        try {
            $this->download([...$config, 'database_path' => $temporary]);
            $this->validate($temporary);

            if (! chmod($temporary, 0600) || ! rename($temporary, $path)) {
                throw new RuntimeException('Unable to publish staged GeoIP database.');
            }
        } finally {
            if (is_file($temporary)) {
                unlink($temporary);
            }
        }
    }

    protected function download(array $config): void
    {
        // The updater only downloads; it must not open or seed the staged file.
        $service = new class($config) extends MaxMindDatabase {
            public function boot(): void {}
        };
        $service->update();
    }

    protected function validate(string $path): void
    {
        $reader = new Reader($path);
        try {
            if (! str_ends_with($reader->metadata()->databaseType, '-City')) {
                throw new RuntimeException('Expected a MaxMind City database.');
            }
        } finally {
            $reader->close();
        }
    }
}
