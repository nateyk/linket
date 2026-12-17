<?php

namespace Tests\Feature;

use App\Models\User;
use Common\Auth\Models\OtpCode;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Tests\TestCase;

class EmailVerificationControllerTest extends TestCase
{
    use DatabaseTransactions;

    public function test_authenticated_user_can_resend_their_verification_email(): void
    {
        $user = User::factory()->create(['email_verified_at' => null]);

        $this->actingAs($user)
            ->postJson('/auth/resend-email-verification', [
                'email' => $user->email,
            ])
            ->assertNoContent();
    }

    public function test_authenticated_user_can_validate_their_email_verification_otp(): void
    {
        $user = User::factory()->create(['email_verified_at' => null]);
        OtpCode::query()->create([
            'user_id' => $user->id,
            'type' => OtpCode::TYPE_EMAIL_VERIFICATION,
            'code' => '123456',
            'expires_at' => now()->addMinutes(30),
        ]);

        $this->actingAs($user)
            ->postJson('/auth/validate-email-verification-otp', [
                'code' => '123456',
            ])
            ->assertNoContent();

        $this->assertNotNull($user->fresh()->email_verified_at);
    }
}
