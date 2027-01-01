/** @vitest-environment jsdom */
import {act, cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {Component} from './admin-commerce-insights';

const fixture = vi.hoisted(() => ({mode: 'success', chartError: false, response: {} as any, requestParams: [] as any[], start: '2026-10-01', end: '2026-10-31', resolvePending: undefined as ((value: unknown) => void) | undefined}));
vi.mock('@common/http/query-client', () => ({apiClient: {get: async (_url: string, options: any) => {
  fixture.requestParams.push(options.params);
  if (fixture.mode === 'loading') return new Promise(resolve => {fixture.resolvePending = resolve;});
  if (fixture.mode === 'error') throw new Error('network error');
  return {data: fixture.response};
}}}));
vi.mock('react-router', async importOriginal => ({...(await importOriginal() as any), useOutletContext: () => ({dateRange: {start: {toAbsoluteString: () => fixture.start, timeZone: 'UTC'}, end: {toAbsoluteString: () => fixture.end}}})}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: any) => <>{message}</>}));
vi.mock('@ui/i18n/formatted-number', () => ({FormattedNumber: ({value}: any) => <>{value}</>}));
vi.mock('@ui/i18n/formatted-currency', () => ({FormattedCurrency: ({valueInCents}: any) => <>{valueInCents} cents</>}));
vi.mock('@ui/i18n/formatted-date', () => ({FormattedDate: ({date}: any) => <>{date}</>}));
vi.mock('@ui/i18n/selected-locale', () => ({useSelectedLocale: () => ({localeCode: 'en'})}));
vi.mock('@shadcn/chart/chart', () => ({Chart: {Container: ({children}: any) => {if (fixture.chartError) throw new Error('chart unavailable'); return <div>{children}</div>;}, Tooltip: ({content}: any) => content ?? null, TooltipContent: ({labelFormatter}: any) => <span data-testid="tooltip-label">{labelFormatter('2026-10-01')}</span>}}));
vi.mock('recharts', () => ({Area: ({name}: any) => <span>{name}</span>, AreaChart: ({children, data}: any) => <div><output data-testid="chart-data">{JSON.stringify(data)}</output>{children}</div>, CartesianGrid: () => null, XAxis: ({tickFormatter}: any) => tickFormatter ? <span data-testid="axis-label">{tickFormatter('2026-10-01')}</span> : null, YAxis: () => null}));

const empty = {
  data: {
    currency: 'ETB', period: {start: '', end: ''},
    sales: {gross_sales_cents: 0, refunds_cents: 0, net_sales_cents: 0, creator_earnings_cents: 0, platform_fees_cents: 0, paid_orders: 0, unique_customers: 0},
    creator_trend: [], subscriptions: {revenue_cents: 0, active_paid: 0, pro_creators: 0, free_creators: 0},
    payouts: {paid_cents: 0, pending_cents: 0}, platform: {new_users: 0, total_users: 0, total_products: 0, published_products: 0, selling_creators: 0, active_creators: 0, creator_count: 0, pro_creators: 0, free_creators: 0}, trend: [], top_products: [], recent_orders: [],
  },
};

beforeEach(() => { fixture.mode = 'success'; fixture.chartError = false; fixture.response = structuredClone(empty); fixture.requestParams = []; fixture.start = '2026-10-01'; fixture.end = '2026-10-31'; fixture.resolvePending = undefined; });
afterEach(cleanup);
function renderPage() {
  const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
  const wrapper = ({children}: {children: React.ReactNode}) => (
    <QueryClientProvider client={client}>
      <MemoryRouter>{children}</MemoryRouter>
    </QueryClientProvider>
  );
  return render(<Component />, {wrapper});
}

it('renders Chapa net sales, subscription revenue and product rankings from API data', async () => {
  fixture.response.data.sales = {
    gross_sales_cents: 15000, refunds_cents: 2500, net_sales_cents: 12500,
    creator_earnings_cents: 11250, platform_fees_cents: 1250,
    paid_orders: 3, unique_customers: 2,
  };
  fixture.response.data.trend = [{date: '2026-10-01', paid_orders: 3, gross_sales_cents: 15000, refunds_cents: 2500, net_sales_cents: 12500}];
  fixture.response.data.creator_trend = [{date: '2026-10-01', new_creators: 2}];
  fixture.response.data.subscriptions.revenue_cents = 50000;
  fixture.response.data.top_products = [{id: 1, title: 'Chapa guide', paid_orders: 3, gross_sales_cents: 15000, refunds_cents: 2500, net_sales_cents: 12500}];
  renderPage();
  expect((await screen.findAllByText('Net sales')).length).toBeGreaterThan(0);
  expect(screen.getAllByText('12500 cents').length).toBeGreaterThan(0);
  expect(screen.getByText('Chapa subscription revenue')).toBeTruthy();
  expect(screen.getByText('Chapa guide')).toBeTruthy();
  expect(screen.queryByText('Pending verifications')).toBeNull();
  expect(await screen.findByText('Gross sales (ETB)')).toBeTruthy();
  await waitFor(() => expect(screen.getAllByTestId('chart-data')).toHaveLength(2));
  const charts = screen.getAllByTestId('chart-data');
  expect(JSON.parse(charts[0].textContent!)[0]).toMatchObject({grossSales: 150, netSales: 125});
  expect(JSON.parse(charts[1].textContent!)).toEqual([{date: '2026-10-01', new_creators: 2}]);
  expect(screen.getByTestId('axis-label').textContent).toBe(screen.getByTestId('tooltip-label').textContent);
  expect(fixture.requestParams).toContainEqual({start_date: '2026-10-01', end_date: '2026-10-31', timezone: 'UTC'});
});

it('renders useful empty states without retired payment widgets', async () => {
  renderPage();
  expect(await screen.findByText('No sales in this period')).toBeTruthy();
  expect(screen.getByText('No new creators in this period.')).toBeTruthy();
  expect(screen.getByText('No product sales in this period.')).toBeTruthy();
});

it('renders loading and error states', async () => {
  fixture.mode = 'loading'; renderPage();
  expect(document.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
  cleanup(); fixture.mode = 'error'; renderPage();
  expect(await screen.findByText('Unable to load Linket insights')).toBeTruthy();
});

it('does not label previous-date financial values as current while another range loads', async () => {
  fixture.response.data.sales.net_sales_cents = 12500;
  const view = renderPage();
  expect((await screen.findAllByText('12500 cents')).length).toBeGreaterThan(0);

  fixture.start = '2026-11-01';
  fixture.end = '2026-11-30';
  fixture.mode = 'loading';
  view.rerender(<Component />);
  expect(await screen.findByRole('status', {name: 'Loading Linket insights'})).toBeTruthy();
  expect(screen.queryAllByText('12500 cents')).toHaveLength(0);

  await waitFor(() => expect(fixture.resolvePending).toBeTypeOf('function'));
  await act(async () => {
    fixture.resolvePending?.({data: structuredClone(empty)});
  });
  expect(await screen.findByText('No sales in this period')).toBeTruthy();
  expect(screen.queryAllByText('12500 cents')).toHaveLength(0);
  expect(fixture.requestParams).toContainEqual({start_date: '2026-11-01', end_date: '2026-11-30', timezone: 'UTC'});
});

it('retries a failed current date range without exposing prior financial results', async () => {
  fixture.response.data.sales.net_sales_cents = 12500;
  const view = renderPage();
  expect((await screen.findAllByText('12500 cents')).length).toBeGreaterThan(0);

  fixture.start = '2026-11-01';
  fixture.end = '2026-11-30';
  fixture.mode = 'error';
  view.rerender(<Component />);
  expect(await screen.findByText('Unable to load Linket insights')).toBeTruthy();
  expect(screen.queryAllByText('12500 cents')).toHaveLength(0);
  expect(screen.queryByText('No sales in this period')).toBeNull();

  fixture.mode = 'success';
  fixture.response = structuredClone(empty);
  fireEvent.click(screen.getByRole('button', {name: 'Retry'}));
  expect(await screen.findByText('No sales in this period')).toBeTruthy();
  expect(fixture.requestParams.at(-1)).toEqual({start_date: '2026-11-01', end_date: '2026-11-30', timezone: 'UTC'});
});

it('keeps the financial summary and tables visible when both chart components throw', async () => {
  fixture.chartError = true;
  fixture.response.data.sales.net_sales_cents = 12500;
  fixture.response.data.trend = [{date: '2026-10-01', paid_orders: 1, gross_sales_cents: 15000, refunds_cents: 2500, net_sales_cents: 12500}];
  fixture.response.data.creator_trend = [{date: '2026-10-01', new_creators: 2}];
  renderPage();
  await waitFor(() => expect(screen.getAllByRole('alert').filter(alert => alert.textContent?.includes('Unable to load chart'))).toHaveLength(2));
  expect(screen.getAllByRole('button', {name: 'Reload page'})).toHaveLength(2);
  expect(screen.getAllByText('12500 cents').length).toBeGreaterThan(0);
  expect(screen.getByText('Recent sales')).toBeTruthy();
  expect(screen.queryByText('Unable to load Linket insights')).toBeNull();
});
