<?php

namespace Tests\Feature;

use App\Kyc\Models\KycVerification;
use Tests\TestCase;

class KycVerificationDecisionIntegrityTest extends TestCase
{
    use KycVerificationFixtures;

    public function testStalePendingDecisionCannotOverwriteCurrentApproval(): void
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
            ->postJson("/api/v1/admin/kyc-verifications/{$old->id}/reject", ['reason' => 'Unreadable'])
            ->assertConflict();
        $this->stateful()
            ->postJson("/api/v1/admin/kyc-verifications/{$old->id}/approve")
            ->assertConflict();

        $this->assertTrue($old->fresh()->isPending());
        $this->assertTrue($current->fresh()->isApproved());
        $this->assertTrue($creator->fresh()->isKycVerified());
        $this->assertSame($current->id, $creator->fresh()->latestKycVerification->id);
    }

    public function testInconsistentCurrentPendingDecisionCannotChangeAccountEligibility(): void
    {
        $creator = $this->createUser();
        $admin = $this->createAdmin();
        $pending = $this->createSubmittedVerification($creator);
        $creator->forceFill(['kyc_status' => KycVerification::STATUS_APPROVED])->save();

        $this->stateful()->actingAs($admin)
            ->postJson("/api/v1/admin/kyc-verifications/{$pending->id}/reject", ['reason' => 'Unreadable'])
            ->assertConflict();
        $this->assertTrue($pending->fresh()->isPending());
        $this->assertTrue($creator->fresh()->isKycVerified());
    }
}
