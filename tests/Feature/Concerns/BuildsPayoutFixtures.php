<?php

namespace Tests\Feature\Concerns;

use App\Kyc\Models\KycVerification;
use App\Models\User;
use App\Storefront\Models\DigitalProductPayoutMethod;
use App\Storefront\Models\DigitalProductWithdrawalMethod;
use App\Storefront\DigitalProductFinance;
use App\Storefront\Ledger\AccountCodes;
use App\Storefront\Ledger\JournalEntryData;
use App\Storefront\Ledger\JournalLineData;
use App\Storefront\Ledger\JournalPostingService;
use Common\Permissions\Models\Permission;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Str;

/** Synthetic funded creator, receiving-account and authentication fixtures for payout tests. */
trait BuildsPayoutFixtures
{
    private function createCreator(bool $verified = false): User
    {
        $user = User::query()->forceCreate([
            'name' => 'Creator ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);

        // Ensure a personal workspace exists (mirrors what ActiveWorkspace would auto-provision).
        if (!\Common\Workspaces\Models\Workspace::query()->where('owner_id', $user->id)->where('is_personal', true)->exists()) {
            (new \Common\Workspaces\Actions\CreateWorkspace())->createPersonalWorkspace($user);
        }

        if ($verified) {
            $this->markCreatorVerified($user);
        }

        return $user;
    }

    private function createVerifiedCreator(): User
    {
        return $this->createCreator(verified: true);
    }

    private function createAdmin(): User
    {
        $admin = User::query()->forceCreate([
            'name' => 'Admin ' . Str::random(6),
            'username' => Str::lower(Str::random(10)),
            'email' => Str::random(8) . '@example.test',
            'password' => bcrypt('password'),
            'email_verified_at' => now(),
        ]);
        $admin->permissions()->attach(
            Permission::query()->firstOrCreate(['name' => 'admin']),
        );

        return $admin;
    }

    private function markCreatorVerified(User $user): void
    {
        // Build a pending KYC verification and approve it so the creator is verified.
        $verification = app(\App\Kyc\KycVerificationService::class)->submit($user, [
            'document_type' => KycVerification::DOCUMENT_TYPE_NATIONAL_ID,
            'document_number' => 'ID-' . Str::random(6),
            'front_of_id_file' => UploadedFile::fake()->image('front.jpg'),
            'back_of_id_file' => UploadedFile::fake()->image('back.jpg'),
            'selfie_file' => UploadedFile::fake()->image('selfie.jpg'),
        ]);
        app(\App\Kyc\KycVerificationService::class)->approve($verification, $this->createAdmin());
        $user->refresh();
    }

    private function creditSale(User $creator, int $cents): void
    {
        $workspaceId = $creator->workspaces()->first()->id;
        // Synthetic, balanced test funding: neither an unbacked earnings row
        // nor a pending provider payment may authorize a withdrawal.
        app(DigitalProductFinance::class)->record(
            $workspaceId,
            $creator->id,
            'sale:' . $creator->id . ':' . $cents,
            'sale',
            $cents,
            'ETB',
            ['available_at' => now(), 'description' => 'Synthetic verified sale'],
        );
        $context = ['creator_id' => $creator->id, 'workspace_id' => $workspaceId];
        app(JournalPostingService::class)->post(
            new JournalEntryData('test_funding', $creator->id, 'sale_' . $cents, 'ETB', $context),
            [
                new JournalLineData(AccountCodes::PLATFORM_CHAPA_CLEARING, $cents, 0, 'ETB', $context),
                new JournalLineData(AccountCodes::CREATOR_AVAILABLE, 0, $cents, 'ETB', $context),
            ],
        );
    }

    private function createPayoutMethod(User $creator, bool $active = true, ?int $minimum = 100, ?int $maximum = null): DigitalProductPayoutMethod
    {
        $code = 'bank_transfer_' . $creator->id . '_' . Str::random(4);
        $withdrawalMethod = DigitalProductWithdrawalMethod::query()->create([
            'name' => 'Bank transfer ' . $code,
            'code' => $code,
            'destination_label' => 'Bank account number',
            'instructions' => null,
            'minimum_amount_cents' => $minimum ?? 0,
            'maximum_amount_cents' => $maximum,
            'is_active' => $active,
            'position' => 1,
        ]);

        return DigitalProductPayoutMethod::query()->create([
            'workspace_id' => $creator->workspaces()->first()->id,
            'creator_id' => $creator->id,
            'withdrawal_method_id' => $withdrawalMethod->id,
            'type' => $withdrawalMethod->code,
            'bank_code' => 'cbe',
            'is_active' => true,
            'status' => 'active',
            'approved_at' => now(),
            'approved_by' => $creator->id,
            'account_holder' => 'Test Creator',
            'destination' => '1234567890',
            'display_label' => 'Bank transfer ending in 7890',
        ]);
    }

    private function stateful(): static
    {
        $csrfToken = 'test-csrf-token';

        return $this->withSession(['_token' => $csrfToken])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', $csrfToken);
    }
}
