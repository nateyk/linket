<?php

namespace Tests\Feature;

use App\Kyc\KycVerificationService;
use App\Kyc\Models\KycVerification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use App\Kyc\Notifications\KycPendingAdminNotification;

class KycVerificationDeletionTest extends TestCase
{
    use KycVerificationFixtures;

    public function testDeletingPendingCurrentRequestRestoresSubmissionAccess(): void
    {
        $creator = $this->createUser();
        $admin = $this->createAdmin();
        $verification = $this->createSubmittedVerification($creator);
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $notice = $admin->unreadNotifications()->where('type', KycPendingAdminNotification::class)->sole();

        $this->stateful()->actingAs($admin)
            ->deleteJson("/api/v1/admin/kyc-verifications/{$verification->id}")
            ->assertOk();
        $this->assertDatabaseMissing('kyc_verifications', ['id' => $verification->id]);
        $this->assertNull($creator->fresh()->kyc_status);
        $this->assertNotNull($notice->fresh()->read_at);
        foreach ((array) $verification->documents as $path) {
            Storage::disk('local')->assertMissing($path);
        }

        $newRequest = $this->createSubmittedVerification($creator->fresh());
        $this->assertTrue($newRequest->isPending());
        $this->assertSame($newRequest->id, $creator->fresh()->latestKycVerification->id);
    }

    public function testDeletingCurrentPendingRestoresRejectedHistoryButNeverChangesNewerRequest(): void
    {
        $creator = $this->createUser();
        $admin = $this->createAdmin();
        $service = app(KycVerificationService::class);
        $earlier = $service->reject($this->createSubmittedVerification($creator), $admin, 'Unreadable');
        $pending = $this->createSubmittedVerification($creator->fresh());
        $this->stateful()->actingAs($admin)
            ->deleteJson("/api/v1/admin/kyc-verifications/{$pending->id}")
            ->assertOk();
        $this->assertSame(KycVerification::STATUS_REJECTED, $creator->fresh()->kyc_status);
        $this->assertSame($earlier->id, $creator->fresh()->latestKycVerification->id);

        $newer = $this->createSubmittedVerification($creator->fresh());
        $this->stateful()->actingAs($admin)
            ->deleteJson("/api/v1/admin/kyc-verifications/{$earlier->id}")
            ->assertOk();
        $this->assertSame(KycVerification::STATUS_PENDING, $creator->fresh()->kyc_status);
        $this->assertSame($newer->id, $creator->fresh()->latestKycVerification->id);
    }

    public function testDeletingSupersededPendingRequestDoesNotResetNewerApprovedStatus(): void
    {
        $creator = $this->createUser();
        $admin = $this->createAdmin();
        $old = $this->createSubmittedVerification($creator);
        $current = KycVerification::create([
            'user_id' => $creator->id,
            'document_type' => KycVerification::DOCUMENT_TYPE_PASSPORT,
            'document_number' => 'synthetic-current',
            'documents' => [],
            'status' => KycVerification::STATUS_APPROVED,
            'reviewed_by' => $admin->id,
            'reviewed_at' => now(),
        ]);
        $creator->forceFill(['kyc_status' => KycVerification::STATUS_APPROVED])->save();

        $this->stateful()->actingAs($admin)
            ->deleteJson("/api/v1/admin/kyc-verifications/{$old->id}")
            ->assertOk();

        $this->assertTrue($creator->fresh()->isKycVerified());
        $this->assertSame($current->id, $creator->fresh()->latestKycVerification->id);
        $this->assertTrue($current->fresh()->isApproved());
    }

    public function testApprovedEvidenceAndInconsistentCurrentRequestCannotBeDeleted(): void
    {
        $creator = $this->createUser();
        $admin = $this->createAdmin();
        $service = app(KycVerificationService::class);
        $verified = $service->approve($this->createSubmittedVerification($creator), $admin);
        $this->stateful()->actingAs($admin)
            ->deleteJson("/api/v1/admin/kyc-verifications/{$verified->id}")
            ->assertConflict();
        $this->assertTrue($verified->fresh()->isApproved());
        $this->assertTrue($creator->fresh()->isKycVerified());
        foreach ((array) $verified->documents as $path) {
            Storage::disk('local')->assertExists($path);
        }

        $another = $this->createUser();
        $pending = $this->createSubmittedVerification($another);
        $another->forceFill(['kyc_status' => KycVerification::STATUS_APPROVED])->save();
        $this->stateful()->actingAs($admin)
            ->deleteJson("/api/v1/admin/kyc-verifications/{$pending->id}")
            ->assertConflict();
        $this->assertTrue($pending->fresh()->isPending());
        $this->assertTrue($another->fresh()->isKycVerified());
    }
}
