<?php

namespace Tests\Feature;

use App\Kyc\KycVerificationService;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;
use Common\Permissions\Models\Permission;

class KycVerificationAdminAccessTest extends TestCase
{
    use KycVerificationFixtures;

    public function testDelegatedAdminUsesExistingDocumentGateAndRecordSpecificLink(): void
    {
        $delegate = $this->createUser();
        $delegate->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin.access']));
        $owner = $this->createUser();
        $verification = $this->createSubmittedVerification($owner);
        $delegate = $delegate->fresh();
        $this->assertFalse($delegate->hasPermission('admin'));
        $this->assertTrue($delegate->hasPermission('admin.access'));
        $path = "/api/v1/admin/kyc-verifications/{$verification->id}/documents/front_of_id";

        $this->stateful()->actingAs($delegate)
            ->getJson("/api/v1/admin/kyc-verifications/{$verification->id}")
            ->assertOk()->assertJsonPath('data.documents.front_of_id', url($path));
        $this->stateful()->get($path)->assertOk();
        $service = app(KycVerificationService::class);
        $admin = $this->createAdmin();
        $old = $service->reject($this->createSubmittedVerification($delegate), $admin, 'Unreadable');
        $this->createSubmittedVerification($delegate->fresh());
        $this->stateful()->actingAs($delegate->fresh())
            ->getJson("/api/v1/admin/kyc-verifications/{$old->id}")
            ->assertOk()
            ->assertJsonPath('data.documents.front_of_id', url("/api/v1/admin/kyc-verifications/{$old->id}/documents/front_of_id"));
    }

    public function testCreatorCanAccessOwnDocumentButCannotUseAdminDocumentEndpoint(): void
    {
        $owner = $this->createUser();
        $verification = $this->createSubmittedVerification($owner);

        $this->stateful()->actingAs($owner->fresh())
            ->getJson("/api/v1/admin/kyc-verifications/{$verification->id}/documents/front_of_id")
            ->assertForbidden();
        $this->stateful()->getJson('/api/v1/kyc/documents/front_of_id')->assertOk();
    }

    public function testDocumentReadAndCleanupCannotTargetAnotherCreatorsFiles(): void
    {
        $owner = $this->createUser();
        $other = $this->createUser();
        $verification = $this->createSubmittedVerification($owner);
        $foreign = "kyc/docs/{$other->id}/unrelated.jpg";
        Storage::disk('local')->put($foreign, 'synthetic');
        $verification->update(['documents' => ['front_of_id' => $foreign]]);
        $admin = $this->createAdmin();

        $this->stateful()->actingAs($admin)
            ->get("/api/v1/admin/kyc-verifications/{$verification->id}/documents/front_of_id")
            ->assertNotFound();
        $this->stateful()->deleteJson("/api/v1/admin/kyc-verifications/{$verification->id}")->assertOk();
        Storage::disk('local')->assertExists($foreign);
    }

    public function testAdminVerificationListRejectsUnboundedOrInvalidFilters(): void
    {
        $this->stateful()->actingAs($this->createAdmin());
        foreach (['perPage=101', 'perPage=0', 'status=bogus', 'document_type=bogus', 'page=0'] as $query) {
            $this->getJson('/api/v1/admin/kyc-verifications?'.$query)->assertUnprocessable();
        }
    }
}
