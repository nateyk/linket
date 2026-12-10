<?php

namespace App\Console\Commands;

use App\Analytics\Services\GeoIpDatabaseUpdater;
use Illuminate\Console\Command;
use Throwable;

class UpdateGeoIpDatabaseCommand extends Command
{
    protected $signature = 'linket:geoip-update';

    protected $description = 'Update the local MaxMind City database without replacing a working database on failure';

    public function handle(): int
    {
        $config = config('geoip.services.maxmind_database', []);
        $url = $config['update_url'] ?? '';
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);

        if (empty($query['license_key']) || empty($config['database_path'])) {
            $this->error('Configure MAXMIND_LICENSE_KEY and the local GeoIP database path first.');

            return self::FAILURE;
        }

        try {
            app(GeoIpDatabaseUpdater::class)->update($config);
        } catch (Throwable) {
            // Vendor exceptions may include the MaxMind license key in their URL.
            $this->error('GeoIP update failed. The previous database was not replaced. Check download access, PHP memory and storage permissions.');

            return self::FAILURE;
        }

        $this->info('GeoIP City database updated and validated.');

        return self::SUCCESS;
    }
}
