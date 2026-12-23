<?php

namespace Tests\Feature;

use Common\Settings\Manager\ValidateSettingsManagerData;
use Common\Settings\Validators\AnalyticsCredentialsValidator;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class AnalyticsCredentialsValidatorTest extends TestCase
{
    public function test_tracking_id_can_be_saved_without_reporting_credentials(): void
    {
        $validator = $this->validator();

        $this->assertFalse($validator->fails(['analytics.tracking_code' => 'G-TEST123']));
        $this->assertSame([], $validator->verifiedPaths);
        $this->assertArrayHasKey('analytics_group', $validator->fails(['analytics.tracking_code' => 'GTM-TEST123']));
    }

    public function test_reporting_requires_a_numeric_property_and_service_account(): void
    {
        $validator = $this->validator();
        config(['services.google.analytics_property_id' => null]);
        $this->assertArrayHasKey('analytics_group', $validator->fails(['analytics_property_id' => 'G-TEST123']));

        $this->app->useStoragePath(storage_path('framework/testing/missing-analytics-key'));
        $this->assertArrayHasKey('analytics_group', $validator->fails(['analytics_property_id' => '123456']));
        $this->assertSame([], $validator->verifiedPaths);
    }

    public function test_invalid_upload_does_not_replace_existing_credentials(): void
    {
        $originalStorage = storage_path();
        $directory = sys_get_temp_dir().DIRECTORY_SEPARATOR.'linket-analytics-'.bin2hex(random_bytes(8));
        mkdir($directory.'/laravel-analytics', 0700, true);
        $keyPath = $directory.'/laravel-analytics/certificate.json';
        file_put_contents($keyPath, 'existing key');
        $this->app->useStoragePath($directory);
        config(['setting-validators' => [AnalyticsCredentialsValidator::class], 'services.google.analytics_property_id' => '123456']);
        $this->app->instance(AnalyticsCredentialsValidator::class, $this->validator());
        $upload = UploadedFile::fake()->createWithContent('key.json', '{"type":"invalid"}');
        $this->app->instance('request', Request::create('/', 'POST', [], [], ['certificate' => $upload]));

        try {
            (new ValidateSettingsManagerData())->execute();
            $this->fail('Invalid credentials should be rejected.');
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey('analytics_group', $exception->errors());
            $this->assertSame('existing key', file_get_contents($keyPath));
        } finally {
            $this->app->useStoragePath($originalStorage);
            unlink($keyPath);
            rmdir($directory.'/laravel-analytics');
            rmdir($directory);
        }
    }

    public function test_valid_upload_is_verified_before_being_stored(): void
    {
        $originalStorage = storage_path();
        $directory = sys_get_temp_dir().DIRECTORY_SEPARATOR.'linket-analytics-'.bin2hex(random_bytes(8));
        mkdir($directory, 0700);
        $this->app->useStoragePath($directory);
        config(['setting-validators' => [AnalyticsCredentialsValidator::class], 'services.google.analytics_property_id' => '123456']);
        $validator = $this->validator();
        $this->app->instance(AnalyticsCredentialsValidator::class, $validator);
        $contents = json_encode(['type' => 'service_account', 'client_email' => 'test@example.test', 'private_key' => 'synthetic']);
        $upload = UploadedFile::fake()->createWithContent('key.json', $contents);
        $this->app->instance('request', Request::create('/', 'POST', [], [], ['certificate' => $upload]));
        $keyPath = $directory.'/laravel-analytics/certificate.json';

        try {
            (new ValidateSettingsManagerData())->execute();
            $this->assertSame([$upload->getPathname()], $validator->verifiedPaths);
            $this->assertSame($contents, file_get_contents($keyPath));
        } finally {
            $this->app->useStoragePath($originalStorage);
            if (is_file($keyPath)) {
                unlink($keyPath);
            }
            if (is_dir($directory.'/laravel-analytics')) {
                rmdir($directory.'/laravel-analytics');
            }
            rmdir($directory);
        }
    }

    private function validator(): AnalyticsCredentialsValidator
    {
        return new class extends AnalyticsCredentialsValidator {
            public array $verifiedPaths = [];

            protected function verifyReport(string $path): void
            {
                $this->verifiedPaths[] = $path;
            }
        };
    }
}
