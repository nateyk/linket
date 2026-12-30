<?php

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\Auth;

uses(DatabaseTransactions::class);

test('single device login preserves the new session while revoking the previous password hash', function () {
    settings()->set('single_device_login', true);
    settings()->set('require_email_confirmation', false);
    $user = User::factory()->create([
        'password' => 'SessionTestPassword123!',
    ]);
    $originalPasswordHash = $user->getAuthPassword();
    $originalSessionHash = Auth::guard('web')->hashPasswordForCookie($originalPasswordHash);

    $login = $this->postJson('/auth/login', [
        'email' => $user->email,
        'password' => 'SessionTestPassword123!',
        'remember' => true,
    ])->assertOk();

    $newPasswordHash = $user->fresh()->getAuthPassword();
    expect($newPasswordHash)->not->toBe($originalPasswordHash);
    $login->assertSessionHas(
        'password_hash_web',
        Auth::guard('web')->hashPasswordForCookie($newPasswordHash),
    );

    // Exercise the stateful API with a fresh guard, not the user cached
    // by the login request.
    $this->app['auth']->forgetGuards();
    $this->withHeader('Referer', config('app.url').'/dashboard')
        ->getJson('/api/v1/user-sessions')
        ->assertOk();

    // An existing session with the pre-login hash must still be rejected.
    $this->withSession(['password_hash_web' => $originalSessionHash]);
    $this->app['auth']->forgetGuards();
    $this->getJson('/api/v1/user-sessions')->assertUnauthorized();
});
