<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\Carbon;
use Common\Admin\Analytics\Actions\BuildGoogleAnalyticsReport;
use Common\Database\Metrics\MetricDateRange;
use Common\Permissions\Models\Permission;
use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use RuntimeException;
use Tests\TestCase;

class AdminVisitorsAnalyticsTest extends TestCase
{
    use DatabaseTransactions;

    public function testProviderValuesAndTrueZeroUseTheDocumentedPageViewsField(): void
    {
        $user = $this->reportsUser();
        Cache::put('adminReport.main.'.json_encode([]), ['pageViews' => ['total' => 99]], now()->addMinute());
        foreach ([7, 0] as $views) {
            Cache::forget('adminReport.main.v2.'.json_encode([]));
            $this->app->bind(BuildGoogleAnalyticsReport::class, fn($app, $params) => new SyntheticGoogleVisitorsReport($params['params'], $views));
            $this->stateful()->actingAs($user)
                ->getJson('/api/v1/admin/analytics/report')
                ->assertOk()
                ->assertJsonPath('data.page_views.total', $views)
                ->assertJsonMissingPath('data.pageViews');
        }
        Cache::forget('adminReport.main.'.json_encode([]));
    }

    public function testProviderFailureIsUnavailableNotZeroAndSuccessfulRetryIsNotCachedAsFailure(): void
    {
        $user = $this->reportsUser();
        $this->app->bind(BuildGoogleAnalyticsReport::class, function () {
            throw new RuntimeException('Synthetic private provider failure');
        });
        Cache::forget('adminReport.main.v2.'.json_encode([]));
        $this->stateful()->actingAs($user)->getJson('/api/v1/admin/analytics/report')
            ->assertStatus(503)
            ->assertJsonPath('message', 'Analytics reporting is temporarily unavailable.')
            ->assertJsonMissingPath('data')
            ->assertDontSee('Synthetic private provider failure');

        $this->app->bind(BuildGoogleAnalyticsReport::class, fn($app, $params) => new SyntheticGoogleVisitorsReport($params['params'], 0));
        $this->stateful()->getJson('/api/v1/admin/analytics/report')
            ->assertOk()->assertJsonPath('data.page_views.total', 0);
    }

    public function testVisitorReportStillRequiresExistingReportPermission(): void
    {
        $user = User::factory()->create(['email_verified_at' => now()]);
        $this->stateful()->actingAs($user)->getJson('/api/v1/admin/analytics/report')->assertForbidden();
    }

    private function reportsUser(): User
    {
        config(['app.demo' => false]);
        $user = User::factory()->create(['email_verified_at' => now()]);
        $user->permissions()->attach(Permission::query()->firstOrCreate(['name' => 'reports.view']));
        return $user;
    }

    private function stateful(): static
    {
        return $this->withSession(['_token' => 'test-csrf-token'])
            ->withHeader('Referer', config('app.url'))
            ->withHeader('X-CSRF-TOKEN', 'test-csrf-token');
    }
}

class SyntheticGoogleVisitorsReport extends BuildGoogleAnalyticsReport
{
    public function __construct(array $params, private int $views)
    {
        $this->dateRange = new MetricDateRange(
            start: $params['start_date'] ?? null,
            end: $params['end_date'] ?? null,
            timezone: $params['timezone'] ?? null,
        );
    }

    protected function performQuery(MetricDateRange $dateRange, array $options): Collection
    {
        // Never construct the external analytics SDK or access real provider data.
        return collect();
    }

    protected function fetchVisitorsAndPageViews(MetricDateRange $dateRange): Collection
    {
        return collect([['date' => Carbon::parse($dateRange->start), 'value' => $this->views]]);
    }
}
