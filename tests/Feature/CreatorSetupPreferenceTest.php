<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CreatorSetupPreferenceTest extends TestCase
{
    use DatabaseTransactions;

    public function test_guests_cannot_read_or_write_the_preference(): void
    {
        $this->withDashboardSession();

        $this->getJson('/api/v1/creator-setup/preference')->assertUnauthorized();
        $this->postJson('/api/v1/creator-setup/dismiss')->assertUnauthorized();
    }

    public function test_dismissal_is_persistent_idempotent_and_scoped_to_the_signed_in_user(): void
    {
        $creator = User::factory()->create();
        $other = User::factory()->create();

        $this->withDashboardSession();

        $this->actingAs($creator)->getJson('/api/v1/creator-setup/preference')
            ->assertOk()->assertJsonPath('dismissed', false);

        $this->postJson('/api/v1/creator-setup/dismiss', ['user_id' => $other->id])
            ->assertOk()->assertJsonPath('dismissed', true);

        $timestamp = DB::table('users')->where('id', $creator->id)->value('creator_setup_dismissed_at');
        $this->assertNotNull($timestamp);
        $this->assertDatabaseHas('users', ['id' => $other->id, 'creator_setup_dismissed_at' => null]);

        $this->travel(1)->minute();
        $this->postJson('/api/v1/creator-setup/dismiss')->assertOk()->assertJsonPath('dismissed', true);
        $this->assertDatabaseHas('users', ['id' => $creator->id, 'creator_setup_dismissed_at' => $timestamp]);
        $this->travelBack();

        $this->actingAs($creator->fresh())->getJson('/api/v1/creator-setup/preference')
            ->assertOk()->assertJsonPath('dismissed', true);
        $this->actingAs($other)->getJson('/api/v1/creator-setup/preference')
            ->assertOk()->assertJsonPath('dismissed', false);
    }

    private function withDashboardSession(): void
    {
        $this
            ->withSession(['_token' => 'test-csrf-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'test-csrf-token');
    }
}
