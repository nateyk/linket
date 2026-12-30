/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {Component} from './admin-visitors-insights';

const report = vi.hoisted(() => vi.fn());
vi.mock('@app/gen/analytics', () => ({generateVisitorsReport: report}));
vi.mock('react-router', () => ({
  useOutletContext: () => ({
    dateRange: {
      start: {toAbsoluteString: () => '2026-12-01', timeZone: 'UTC'},
      end: {toAbsoluteString: () => '2026-12-07'},
    },
  }),
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => message,
}));
vi.mock('@shadcn/alert/alert', () => ({
  Alert: {Root: 'section', Title: 'h2', Description: 'p'},
}));
vi.mock('@shadcn/button/button', () => ({Button: 'button'}));
vi.mock('@shadcn/spinner/spinner', () => ({Spinner: 'span'}));
vi.mock('@common/admin/analytics/visitors-report-charts', () => ({
  VisitorsReportCharts: ({report}: {report: {page_views: {total: number}}}) => (
    <div>Total views: {report.page_views.total}</div>
  ),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderReport() {
  return render(
    <QueryClientProvider
      client={new QueryClient({defaultOptions: {queries: {retry: false}}})}
    >
      <Component />
    </QueryClientProvider>,
  );
}
describe('visitor report availability', () => {
  it('shows a retryable failure instead of false zero and accepts genuine zero', async () => {
    report
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce({data: {page_views: {total: 0}}});
    renderReport();
    expect(screen.getByText('Loading visitor analytics')).toBeTruthy();
    await screen.findByText('Visitor analytics unavailable');
    expect(screen.queryByText('Total views: 0')).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
    expect(await screen.findByText('Total views: 0')).toBeTruthy();
  });
  it('does not silently display zero for the obsolete camel-case report field', async () => {
    report.mockResolvedValue({data: {pageViews: {total: 7}}});
    renderReport();
    expect(
      await screen.findByText('Visitor analytics unavailable'),
    ).toBeTruthy();
    expect(screen.queryByText('Total views: 0')).toBeNull();
  });
});
