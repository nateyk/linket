<?php

use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseTransactions;

uses(DatabaseTransactions::class);

test('guests requesting a user profile are not met with a server error', function () {
    $user = User::factory()->create();

    $status = statefulUserShow()
        ->getJson("/api/v1/users/{$user->id}")
        ->status();

    // Result depends on whether the seeded guest role has users.view.
    expect($status)->toBeIn([200, 403]);
});

test('authenticated user can view their own profile', function () {
    $user = User::factory()->create();

    statefulUserShow()
        ->actingAs($user)
        ->getJson("/api/v1/users/{$user->id}")
        ->assertOk();
});

function statefulUserShow()
{
    $csrfToken = 'test-csrf-token';
    test()->flushSession();

    return test()
        ->withSession(['_token' => $csrfToken])
        ->withHeader('Referer', config('app.url'))
        ->withHeader('X-CSRF-TOKEN', $csrfToken);
}
