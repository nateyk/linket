<?php

namespace Tests\Feature;

use App\Kyc\KycVerificationService;
use App\Kyc\Models\KycVerification;
use App\Models\User;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

trait KycVerificationFixtures
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Notification::fake();
        settings()->save([
            'kyc.enabled' => true,
            'kyc.selfie_verification' => true,
        ]);
    }

    private function createSubmittedVerification(
        User $user,
        string $documentType = KycVerification::DOCUMENT_TYPE_NATIONAL_ID,
    ): KycVerification {
        $payload = $documentType === KycVerification::DOCUMENT_TYPE_PASSPORT
            ? ['passport_file' => UploadedFile::fake()->image('passport.jpg')]
            : [
                'front_of_id_file' => UploadedFile::fake()->image('front.jpg'),
                'back_of_id_file' => UploadedFile::fake()->image('back.jpg'),
            ];

        return app(\App\Kyc\KycVerificationService::class)->submit($user, [
            'document_type' => $documentType,
            'document_number' => 'ID-' . Str::random(6),
            'selfie_file' => UploadedFile::fake()->image('selfie.jpg'),
            ...$payload,
        ]);
    }

    private function stateful(): static
    {
        $csrfToken = 'test-csrf-token';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }

    private function createUser(): User
    {
        return User::query()->forceCreate([
            'name' => 'Creator ' . Str::random(8),
            'username' => Str::lower(Str::random(12)),
            'email' => Str::random(12) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
    }

    private function createAdmin(): User
    {
        $admin = User::query()->forceCreate([
            'name' => 'Admin ' . Str::random(8),
            'username' => Str::lower(Str::random(12)),
            'email' => Str::random(12) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $admin->permissions()->attach(
            Permission::query()->firstOrCreate(['name' => 'admin']),
        );

        return $admin;
    }
}
