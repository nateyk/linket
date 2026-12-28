<?php

use App\Models\User;
use App\Stores\Models\Store;
use Common\Workspaces\Actions\CreateWorkspace;
use Illuminate\Foundation\Testing\DatabaseTransactions;

uses(DatabaseTransactions::class);

function creatorStoreForFollowing(User $creator): Store
{
    $workspace = app(CreateWorkspace::class)->createPersonalWorkspace($creator);

    return Store::factory()->create([
        'user_id' => $creator->id,
        'workspace_id' => $workspace->id,
        'builder_mode' => Store::BUILDER_MODE_CREATOR_PROFILE,
        'profile_config' => [
            'display_name' => $creator->name,
            'allow_customer_messages' => true,
        ],
    ]);
}

test('a guest can read creator follow status without changing it', function () {
    $creator = User::factory()->create();
    $store = creatorStoreForFollowing($creator);

    $this->getJson("/api/v1/public/stores/{$store->id}/follow")
        ->assertOk()
        ->assertJsonPath('following', false)
        ->assertJsonPath('followers_count', 0);
});

test('authenticated customers can follow and unfollow a creator idempotently', function () {
    $creator = User::factory()->create();
    $customer = User::factory()->create();
    $store = creatorStoreForFollowing($creator);

    creatorFollowingStateful($this)->actingAs($customer)
        ->postJson("/api/v1/creators/{$store->id}/follow")
        ->assertOk()
        ->assertJsonPath('following', true)
        ->assertJsonPath('followers_count', 1);

    creatorFollowingStateful($this)->actingAs($customer)
        ->postJson("/api/v1/creators/{$store->id}/follow")
        ->assertOk()
        ->assertJsonPath('following', true)
        ->assertJsonPath('followers_count', 1);

    $this->assertDatabaseCount('creator_followables', 1);

    creatorFollowingStateful($this)->actingAs($customer)
        ->deleteJson("/api/v1/creators/{$store->id}/follow")
        ->assertOk()
        ->assertJsonPath('following', false)
        ->assertJsonPath('followers_count', 0);
});

test('a creator cannot follow their own storefront', function () {
    $creator = User::factory()->create();
    $store = creatorStoreForFollowing($creator);

    creatorFollowingStateful($this)->actingAs($creator)
        ->postJson("/api/v1/creators/{$store->id}/follow")
        ->assertUnprocessable();

    $this->assertDatabaseCount('creator_followables', 0);
});

test('my portal following returns only active followed creator storefronts', function () {
    $creator = User::factory()->create(['name' => 'Followed Creator']);
    $customer = User::factory()->create();
    $store = creatorStoreForFollowing($creator);

    creatorFollowingStateful($this)->actingAs($customer)
        ->postJson("/api/v1/creators/{$store->id}/follow")
        ->assertOk();

    creatorFollowingStateful($this)->actingAs($customer)
        ->getJson('/api/v1/me/following')
        ->assertOk()
        ->assertJsonPath('pagination.data.0.id', $store->id)
        ->assertJsonPath('pagination.data.0.user.name', 'Followed Creator')
        ->assertJsonPath('pagination.data.0.followers_count', 1);
});

function creatorFollowingStateful(object $testCase): object
{
    $csrfToken = 'creator-following-test-token';

    return $testCase->withSession(['_token' => $csrfToken])
        ->withHeader('Referer', config('app.url'))
        ->withHeader('X-CSRF-TOKEN', $csrfToken);
}

