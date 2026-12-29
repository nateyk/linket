/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, within} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, it, vi} from 'vitest';
import type {DateRangeValue} from '@ui/forms/input-field/date/date-range-picker/date-range-value';
import {TrackedEventsInsights} from './tracked-events-insights';

const fixture = vi.hoisted(() => ({fail: true}));
vi.mock('@app/dashboard/reports/tracked-events-queries', () => ({
  trackedEventsReportOptions: (params: Record<string, string>) => ({
    queryKey: ['tracked-events', 'report', params],
    queryFn: async () => {
      if (fixture.fail && ['events', 'devices', 'countries'].includes(params.metric!)) {
        throw new Error('Synthetic network failure');
      }
      return {data: {[params.metric!]: {data: [], total: 0}}};
    },
  }),
}));
vi.mock('@common/workspace/workspace-store', () => ({
  useWorkspaceStore: (select: (state: any) => unknown) => select({activeWorkspace: {id: 1}}),
}));
vi.mock('@common/admin/analytics/geo-chart/use-google-geo-chart', () => ({useGoogleGeoChart: () => {}}));
vi.mock('@common/admin/analytics/report-date-selector', () => ({ReportDateSelector: () => null}));
vi.mock('@common/datatable/filters/add-filter-button', () => ({AddFilterButton: () => null}));
vi.mock('@common/datatable/filters/filter-list/filter-list', () => ({FilterList: () => null}));
vi.mock('@ui/i18n/selected-locale', () => ({useSelectedLocale: () => ({localeCode: 'en'})}));

afterEach(() => {
  cleanup();
  fixture.fail = true;
  vi.unstubAllGlobals();
});

it('distinguishes failed insight requests from empty reports and retries each affected card', async () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  const dateRange = {
    start: {toAbsoluteString: () => '2026-12-01T00:00:00Z', timeZone: 'UTC'},
    end: {toAbsoluteString: () => '2026-12-29T23:59:59Z'},
  } as DateRangeValue;
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TrackedEventsInsights dateRange={dateRange} allFilters={[]} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  for (const title of ['Engagements over time', 'Top devices', 'Top Locations']) {
    const card = screen.getByText(title).closest('[data-slot="card"]') as HTMLElement;
    expect(await within(card).findByText('Unable to load analytics')).toBeTruthy();
    expect(within(card).queryByText('No matching data for the selected filters')).toBeNull();
  }
  fixture.fail = false;
  for (const title of ['Engagements over time', 'Top devices', 'Top Locations']) {
    const card = screen.getByText(title).closest('[data-slot="card"]') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', {name: 'Retry'}));
    expect(await within(card).findByText('No matching data for the selected filters')).toBeTruthy();
    expect(within(card).queryByText('Unable to load analytics')).toBeNull();
  }
  client.clear();
});
