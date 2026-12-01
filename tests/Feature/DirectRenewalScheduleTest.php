<?php

namespace Tests\Feature;

use Illuminate\Console\Scheduling\Schedule;
use Tests\TestCase;

class DirectRenewalScheduleTest extends TestCase
{
    public function test_direct_renewals_are_scheduled_hourly_like_chapa(): void
    {
        $events = collect(app(Schedule::class)->events());

        $commands = $events
            ->map(fn ($event) => (string) ($event->command ?? $event->description ?? ''))
            ->implode("\n");

        $this->assertStringContainsString('billing:process-chapa-renewals', $commands);
        $this->assertStringNotContainsString('billing:process-direct-renewals', $commands);

        $chapa = $events->first(
            fn ($event) => str_contains((string) ($event->command ?? ''), 'billing:process-chapa-renewals'),
        );

        $this->assertNotNull($chapa);
        $this->assertSame('0 * * * *', $chapa->expression);
    }
}
