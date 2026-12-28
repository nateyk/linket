<?php

namespace Tests\Feature;

use App\Models\User;
use Common\Auth\Models\OtpCode;
use Common\Auth\Notifications\EmailLoginOtp;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class EmailLoginControllerTest extends TestCase
{
    use DatabaseTransactions;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withSession(['_token' => 'email-login-test-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'email-login-test-token');
    }

    public function test_existing_account_can_sign_in_with_a_single_use_email_code(): void
    {
        Notification::fake();
        $user = User::factory()->create(['email' => 'Buyer@Example.com']);

        $this->postJson('/auth/email/login-code', ['email' => 'buyer@example.com'])
            ->assertOk()
            ->assertJsonPath(
                'message',
                'If an account exists for that email, we will send a sign-in code shortly.',
            );

        $otp = OtpCode::query()
            ->where('user_id', $user->id)
            ->where('type', OtpCode::TYPE_EMAIL_LOGIN)
            ->firstOrFail();
        Notification::assertSentTo($user, EmailLoginOtp::class);

        $response = $this->postJson('/auth/email/login', [
            'email' => 'BUYER@example.com',
            'code' => $otp->code,
            'remember' => true,
        ]);

        $response->assertOk()->assertJsonStructure(['bootstrapData', 'two_factor', 'url']);
        $this->assertAuthenticatedAs($user);
        $this->assertDatabaseMissing('otp_codes', ['id' => $otp->id]);
        $this->assertNull(session('auth.email_login.email'));
    }

    public function test_unknown_account_gets_the_same_generic_response_without_an_otp(): void
    {
        $response = $this->postJson('/auth/email/login-code', [
            'email' => 'not-registered@example.com',
        ]);

        $response->assertOk()->assertJsonPath(
            'message',
            'If an account exists for that email, we will send a sign-in code shortly.',
        );
        $this->assertDatabaseMissing('otp_codes', [
            'type' => OtpCode::TYPE_EMAIL_LOGIN,
        ]);
    }

    public function test_invalid_and_replayed_codes_cannot_create_a_session(): void
    {
        Notification::fake();
        $user = User::factory()->create();

        $this->postJson('/auth/email/login-code', ['email' => $user->email])->assertOk();
        $otp = OtpCode::query()
            ->where('user_id', $user->id)
            ->where('type', OtpCode::TYPE_EMAIL_LOGIN)
            ->firstOrFail();

        $this->postJson('/auth/email/login', [
            'email' => $user->email,
            'code' => '000000',
        ])->assertUnprocessable();
        $this->assertGuest();

        $this->postJson('/auth/email/login', [
            'email' => $user->email,
            'code' => $otp->code,
        ])->assertOk();
        $this->assertAuthenticatedAs($user);

        Auth::logout();
        $this->postJson('/auth/email/login', [
            'email' => $user->email,
            'code' => $otp->code,
        ])->assertUnprocessable();
        $this->assertGuest();
    }

    public function test_email_login_preserves_the_existing_two_factor_challenge(): void
    {
        Notification::fake();
        $user = User::factory()->create(['two_factor_confirmed_at' => now()]);

        $this->postJson('/auth/email/login-code', ['email' => $user->email])->assertOk();
        $otp = OtpCode::query()
            ->where('user_id', $user->id)
            ->where('type', OtpCode::TYPE_EMAIL_LOGIN)
            ->firstOrFail();

        $this->postJson('/auth/email/login', [
            'email' => $user->email,
            'code' => $otp->code,
        ])
            ->assertOk()
            ->assertJsonPath('two_factor', true);

        $this->assertGuest();
        $this->assertSame($user->id, session('login.id'));
    }
}
