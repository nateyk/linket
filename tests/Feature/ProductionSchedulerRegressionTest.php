<?php

use App\Core\HelpDeskChannel;
use App\Models\User;
use App\Stores\Models\Store;
use Common\Auth\Models\UserSession;
use Common\Logging\Schedule\MonitorsSchedule;
use Common\Logging\Schedule\ScheduleLogItem;
use Illuminate\Database\QueryException;
use Common\Websockets\API\WebsocketAPI;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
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

it('records and atomically increments recent successful schedule runs separately from failures', function () {
    $monitor = new class {
        use MonitorsSchedule {
            recordScheduleLog as public record;
        }
    };
    $signature = 'test:incident-schedule-log';
    $data = ['command' => $signature, 'exit_code' => 0, 'duration' => 42, 'output' => 'synthetic'];

    $monitor->record(new ScheduleLogItem(['ran_at' => now()]), false, $data);
    $monitor->record(new ScheduleLogItem(['ran_at' => now()]), false, $data);
    $monitor->record(new ScheduleLogItem(['ran_at' => now()]), false, [...$data, 'exit_code' => 1]);

    $this->assertDatabaseHas('schedule_log', ['command' => $signature, 'exit_code' => 0, 'count_in_last_hour' => 2]);
    $this->assertDatabaseHas('schedule_log', ['command' => $signature, 'exit_code' => 1, 'count_in_last_hour' => 1]);
    expect(ScheduleLogItem::query()->where('command', $signature)->count())->toBe(2);
});

it('reports a scheduler log database failure without failing the completed task', function () {
    Exceptions::fake();
    $monitor = new class {
        use MonitorsSchedule {
            recordScheduleLog as public record;
        }
    };
    $original = DB::getDefaultConnection();
    config(['database.connections.incident_schedule_probe' => [
        'driver' => 'sqlite',
        'database' => sys_get_temp_dir().'/missing-schedule-'.bin2hex(random_bytes(8)).'.sqlite',
        'prefix' => '',
    ]]);
    DB::setDefaultConnection('incident_schedule_probe');

    try {
        $monitor->record(new ScheduleLogItem(['ran_at' => now()]), false, [
            'command' => 'test:incident-schedule-unavailable',
            'exit_code' => 0,
            'duration' => 42,
            'output' => 'synthetic',
        ]);
    } finally {
        DB::setDefaultConnection($original);
        DB::purge('incident_schedule_probe');
    }

    Exceptions::assertReported(QueryException::class);
    $this->assertDatabaseMissing('schedule_log', ['command' => 'test:incident-schedule-unavailable']);
});
