<?php

namespace Common\Logging\Schedule;

use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Stringable;
use Symfony\Component\Stopwatch\Stopwatch;

trait MonitorsSchedule
{
    protected function monitorSchedule(Schedule $schedule): void
    {
        collect($schedule->events())->each(function (Event $event) {
            $logItem = new ScheduleLogItem();
            $stopwatch = new Stopwatch(true);

            $event->before(function () use ($event, $stopwatch, $logItem) {
                $logItem->ran_at = now();
                $stopwatch->start($event->command ?? $event->description);
            });

            $event->after(function (Stringable $output) use (
                $event,
                $stopwatch,
                $logItem,
            ) {
                $stopwatch->stop($event->command ?? $event->description);

                if ($event->command) {
                    $commandParts = collect(explode(' ', $event->command));
                    $artisanIndex = $commandParts->search(
                        fn($str) => trim($str, '\'"') === 'artisan',
                    );
                    $signatureWithoutArguments = $commandParts->get(
                        $artisanIndex + 1,
                    );
                    $signature = $commandParts
                        ->slice($artisanIndex + 1)
                        ->implode(' ');

                    $namespace = get_class(
                        Artisan::all()[$signatureWithoutArguments],
                    );
                } else {
                    $namespace = $event->description;
                    $signature = $namespace;
                }

                $data = [
                    'command' => $signature,
                    'output' => trim($output->limit(1000)->toString(), "\n"),
                    'exit_code' => $event->exitCode,
                    'duration' => abs(
                        $stopwatch
                            ->getEvent($event->command ?? $event->description)
                            ->getDuration(),
                    ),
                ];

                $this->recordScheduleLog(
                    $logItem,
                    $namespace === ScheduleHealthCommand::class,
                    $data,
                );
            });
        });
    }

    /** @param array{command: string, output: string, exit_code: int|null, duration: int|float} $data */
    protected function recordScheduleLog(
        ScheduleLogItem $logItem,
        bool $heartbeat,
        array $data,
    ): void {
        try {
            $lastLogItem = ScheduleLogItem::query()
                ->where('command', $data['command'])
                ->when(!$heartbeat, fn($query) => $query
                    ->where('exit_code', $data['exit_code'])
                    ->where('ran_at', '>=', now()->subHour()))
                ->latest('ran_at')
                ->first();

            if ($lastLogItem) {
                ScheduleLogItem::query()
                    ->whereKey($lastLogItem->getKey())
                    ->increment('count_in_last_hour', 1, [
                        ...$data,
                        'ran_at' => $logItem->ran_at,
                    ]);
            } else {
                $logItem->fill($data)->save();
            }
        } catch (QueryException $exception) {
            // Monitoring must not turn a completed task into a failure or prevent
            // subsequent tasks from running. Report it; do not fabricate a heartbeat.
            report($exception);
        }
    }
}
