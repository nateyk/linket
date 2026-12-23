<?php

namespace Common\Settings\Validators;

use Common\Admin\Analytics\Actions\BuildGoogleAnalyticsReport;
use Exception;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Config;

class AnalyticsCredentialsValidator
{
    const KEYS = [
        'analytics_property_id',
        'analytics.tracking_code',
        'certificate',
    ];

    public function fails($settings): array|false
    {
        $trackingCode = $settings['analytics.tracking_code'] ?? null;
        if ($trackingCode !== null &&
            (!is_string($trackingCode) || !preg_match('/^G-[A-Z0-9]+$/', $trackingCode))) {
            return ['analytics_group' => __('Enter a GA4 measurement ID starting with G-. A GTM container ID is different.')];
        }

        if (!isset($settings['analytics_property_id']) && !isset($settings['certificate'])) {
            return false;
        }

        $this->setConfigDynamically($settings);
        $propertyId = config('services.google.analytics_property_id');
        if (!is_scalar($propertyId) || !ctype_digit((string) $propertyId)) {
            return ['analytics_group' => __('Enter the numeric Google Analytics property ID for reporting.')];
        }

        $certificate = $settings['certificate'] ?? null;
        if ($certificate instanceof UploadedFile) {
            if (!$certificate->isValid() || $certificate->getSize() > 65536) {
                return ['analytics_group' => __('Upload a valid Google service account JSON key for reporting.')];
            }
            $contents = json_decode($certificate->get(), true);
            if (!is_array($contents) || ($contents['type'] ?? null) !== 'service_account' ||
                empty($contents['client_email']) || empty($contents['private_key'])) {
                return ['analytics_group' => __('Upload a valid Google service account JSON key for reporting.')];
            }
        }

        $path = $certificate instanceof UploadedFile
            ? $certificate->getPathname()
            : storage_path('laravel-analytics/certificate.json');
        if (!is_file($path)) {
            return ['analytics_group' => __('Upload a Google service account JSON key to enable reporting.')];
        }

        try {
            $this->verifyReport($path);
        } catch (Exception) {
            return [
                'analytics_group' => __('Could not verify Google Analytics reporting. Check the property ID and service account access.'),
            ];
        }

        return false;
    }

    protected function verifyReport(string $path): void
    {
        (new BuildGoogleAnalyticsReport([
            'startDate' => now()->subMonth(),
            'endDate' => now(),
            'timezone' => config('app.timezone'),
        ], $path))->execute();
    }

    private function setConfigDynamically(array $settings): void
    {
        if ($propertyId = Arr::get($settings, 'analytics_property_id')) {
            Config::set('services.google.analytics_property_id', $propertyId);
        }
    }
}
