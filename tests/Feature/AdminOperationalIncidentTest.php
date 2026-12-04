<?php

namespace Tests\Feature;

use App\Models\User;
use App\Notifications\AdminActionNotification;
use App\Notifications\AdminOperationalIncident;
use App\Notifications\AdminOperationalSignal;
use App\Payments\Models\ChapaWebhookDelivery;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class AdminOperationalIncidentTest extends TestCase
{
    use DatabaseTransactions;

    public function test_signature_spikes_are_aggregated_and_recover_only_once(): void
    {
        $reviewer = User::factory()->create();
        $reviewer->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'admin.access']));
        $otherUser = User::factory()->create();

        $this->rejectSignatures(9);
        $this->artisan('notifications:monitor-incidents')->assertSuccessful();
        $this->assertFalse(AdminOperationalIncident::query()->exists());

        $this->rejectSignatures(1);
        $this->artisan('notifications:monitor-incidents')->assertSuccessful();
        $this->artisan('notifications:monitor-incidents')->assertSuccessful();
        $this->artisan('notifications:drain-outbox')->assertSuccessful();
        $opened = $reviewer->unreadNotifications()->where('type', AdminActionNotification::class)->sole();
        $this->assertStringContainsString('invalid Chapa webhook signatures', $opened->data['lines'][0]['content']);
        $this->assertStringNotContainsString('private-reference', json_encode($opened->data));
        $this->assertFalse($otherUser->notifications()->exists());

        $this->travel(31)->minutes();
        $this->artisan('notifications:monitor-incidents')->assertSuccessful();
        $this->artisan('notifications:monitor-incidents')->assertSuccessful();
        $this->artisan('notifications:drain-outbox')->assertSuccessful();

        $this->assertNotNull($opened->fresh()->read_at);
        $recovered = $reviewer->unreadNotifications()->where('type', AdminActionNotification::class)->sole();
        $this->assertStringContainsString('Incident cleared', $recovered->data['lines'][0]['content']);

        $this->rejectSignatures(10);
        $this->artisan('notifications:monitor-incidents')->assertSuccessful();
        $this->assertSame(2, AdminOperationalIncident::query()->where('kind', AdminOperationalSignal::WebhookSignatures->value)->count());
    }

    private function rejectSignatures(int $count): void
    {
        for ($i = 0; $i < $count; $i++) {
            ChapaWebhookDelivery::query()->create([
                'tx_ref' => 'private-reference',
                'signature_valid' => false,
                'status' => 'rejected',
                'failure_reason' => 'invalid_signature',
                'received_at' => now(),
            ]);
        }
    }
}
