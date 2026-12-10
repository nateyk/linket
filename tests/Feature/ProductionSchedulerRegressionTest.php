<?php

use App\Core\HelpDeskChannel;
use App\Models\User;
use App\Stores\Models\Store;
use Common\Auth\Models\UserSession;
use Common\Websockets\API\WebsocketAPI;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Livechat\Chats\ChatCycle;

uses(DatabaseTransactions::class);

it('refreshes online agent sessions without touching offline sessions', function () {
    $online = User::factory()->create(['type' => 'agent']);
    $offline = User::factory()->create(['type' => 'agent']);
    $withoutSession = User::factory()->create(['type' => 'agent']);
    $stale = now()->subHour()->startOfSecond();
    $onlineSession = UserSession::factory()->create(['user_id' => $online->id, 'updated_at' => $stale]);
    $offlineSession = UserSession::factory()->create(['user_id' => $offline->id, 'updated_at' => $stale]);

    $this->mock(WebsocketAPI::class)
        ->shouldReceive('getActiveUsersInChannel')
        ->with(HelpDeskChannel::NAME)
        ->once()
        ->andReturn(collect([$online->id, $withoutSession->id]));

    $cycle = new class extends ChatCycle {
        public function prepare(): void
        {
            $this->prepareUsersAndAgents();
        }
    };
    $cycle->prepare();

    expect($onlineSession->fresh()->updated_at->greaterThan($stale))->toBeTrue()
        ->and($offlineSession->fresh()->updated_at->equalTo($stale))->toBeTrue();
});

it('clears only expired leap timestamps and remains safe on repeated runs', function () {
    $table = Store::pivotTable();
    $storeId = random_int(10000000, 20000000);
    $future = now()->addHour()->startOfSecond();
    $rows = [
        ['biolink_id' => $storeId, 'link_id' => 1, 'position' => 1, 'active' => true, 'leap_until' => now()->subHour()],
        ['biolink_id' => $storeId, 'link_id' => 2, 'position' => 2, 'active' => true, 'leap_until' => $future],
        ['biolink_id' => $storeId, 'link_id' => 3, 'position' => 3, 'active' => false, 'leap_until' => null],
    ];
    DB::table($table)->insert($rows);

    $this->artisan('leapLinks:disable')->assertSuccessful();
    $this->artisan('leapLinks:disable')->assertSuccessful();

    $actual = DB::table($table)->where('biolink_id', $storeId)->orderBy('position')->get();
    expect($actual[0]->leap_until)->toBeNull()
        ->and((bool) $actual[0]->active)->toBeTrue()
        ->and((string) $actual[1]->leap_until)->toBe($future->toDateTimeString())
        ->and($actual[2]->leap_until)->toBeNull()
        ->and((bool) $actual[2]->active)->toBeFalse();
});
