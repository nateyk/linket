/** @vitest-environment jsdom */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type {ReactNode} from 'react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {Component} from './admin-payment-activity-page';

const api = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: api}));
vi.mock('@common/ui/dashboard/dashboard-layout', () => ({
  DashboardLayout: {
    MainSection: 'main',
    SectionHeader: 'header',
    SectionTitle: 'h1',
    SidebarToggle: 'span',
    SectionContent: 'section',
  },
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({
    message,
    values,
  }: {
    message: string;
    values?: Record<string, string | number>;
  }) =>
    Object.entries(values ?? {}).reduce(
      (text, [key, value]) => text.replace(':' + key, String(value)),
      message,
    ),
}));
vi.mock('@ui/i18n/format-money', () => ({
  formatMoney: (cents: number, currency: string) =>
    `${cents / 100} ${currency}`,
}));
vi.mock('@ui/i18n/message', () => ({message: (value: string) => value}));
vi.mock('@ui/toast/toast', () => ({toast: vi.fn()}));
vi.mock('@shadcn/alert/alert', () => ({
  Alert: {Root: 'div', Title: 'h3', Description: 'p'},
}));
vi.mock('@shadcn/badge/badge', () => ({Badge: 'span'}));
vi.mock('@shadcn/card/card', () => ({
  Card: {
    Root: 'div',
    Header: 'div',
    Title: 'h2',
    Description: 'p',
    Content: 'div',
  },
}));
vi.mock('@shadcn/table/table', () => ({
  Table: {
    Root: 'table',
    Header: 'thead',
    Head: 'th',
    Body: 'tbody',
    Row: 'tr',
    Cell: 'td',
  },
}));
vi.mock('@shadcn/forms/input/input', () => ({Input: 'input'}));
vi.mock('@shadcn/button/button', () => ({
  Button: ({
    variant: _variant,
    size: _size,
    nativeButton: _native,
    render,
    children,
    ...props
  }: any) =>
    render ? <span>{children}</span> : <button {...props}>{children}</button>,
}));
vi.mock('@shadcn/tooltip/tooltip', () => ({
  Tooltip: {Root: 'div', Trigger: () => null, Content: () => null},
}));
vi.mock('@shadcn/dialog/dialog', () => ({
  Dialog: {
    Root: ({open, children}: {open: boolean; children: ReactNode}) =>
      open ? <div role="dialog">{children}</div> : null,
    Portal: 'div',
    Backdrop: 'div',
    Content: 'div',
    Header: 'div',
    Title: 'h2',
    Description: 'p',
    Body: 'div',
    Footer: 'div',
    CloseButton: 'button',
  },
}));
vi.mock('@shadcn/forms/select/select', async () => {
  const React = await import('react');
  const Context = React.createContext<{
    value: string;
    onValueChange: (value: string) => void;
  }>({
    value: '',
    onValueChange: () => undefined,
  });
  return {
    Select: {
      Root: ({value, onValueChange, children}: any) => (
        <Context.Provider value={{value, onValueChange}}>
          {children}
        </Context.Provider>
      ),
      Trigger: ({children}: {children: ReactNode}) => (
        <div data-testid="selected-option">{children}</div>
      ),
      Value: ({children}: {children: ReactNode}) => <>{children}</>,
      Content: ({children}: any) => {
        const {value, onValueChange} = React.useContext(Context);
        return (
          <select
            aria-label={
              value === 'digital_product' ||
              value === 'subscription' ||
              value.startsWith('subscription_')
                ? 'Payment types'
                : undefined
            }
            value={value}
            onChange={event => onValueChange(event.target.value)}
          >
            {children}
          </select>
        );
      },
      Item: ({value, children}: any) => (
        <option value={value}>{children}</option>
      ),
    },
  };
});
vi.mock('react-router', () => ({
  Link: () => null,
  useSearchParams: () => [new URLSearchParams()],
}));
vi.mock('./admin-payment-disputes-panel', () => ({
  AdminPaymentDisputesPanel: () => null,
}));

const fixture = {
  id: 17,
  uuid: 'synthetic',
  tx_ref: 'test-reference-17',
  purpose: 'subscription_renewal',
  amount: 12,
  currency: 'USD',
  status: 'paid',
  gateway_transaction_id: 'chapa-test-17',
  target: {
    type: 'subscription',
    name: 'Example plan',
    customer: 'buyer@example.test',
  },
};
const health = {
  payments: {pending_count: 3, failed_count: 4},
  queue: {status: 'running', failed_jobs_count: 0},
  scheduler: {status: 'running'},
  webhooks: {received_count_24h: 3, failed_count_24h: 0},
};
let paidTotals: Record<string, number> | undefined;
beforeEach(() => {
  paidTotals = {ETB: 234.5, USD: 12};
  api.get.mockImplementation(async (url: string) => {
    if (url.includes('payment-health')) return {data: health};
    const page = Number(
      new URLSearchParams(url.split('?')[1]).get('page') || 1,
    );
    return {
      data: {
        data: [fixture],
        current_page: page,
        last_page: 2,
        total: 32,
        summary: {
          total_count: 32,
          paid_count: 10,
          pending_count: 15,
          failed_count: 7,
          paid_total: 9999,
          paid_totals_by_currency: paidTotals,
        },
      },
    };
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('shows distinct filtered counts and currency buckets, never a mixed gross or platform net total', async () => {
  render(<Component />);
  const totals = screen.getByRole('region', {name: 'Payment totals'});
  expect(within(totals).getAllByText('—')).toHaveLength(5);
  await within(totals).findByText('234.5 ETB · 12 USD');
  expect(within(totals).getByText('Pending').parentElement?.textContent).toBe(
    'Pending15',
  );
  expect(within(totals).getByText('Failed').parentElement?.textContent).toBe(
    'Failed7',
  );
  expect(
    screen.getByText('Gross payments, not platform net revenue'),
  ).toBeTruthy();
  expect(
    screen.queryByText(/9999|Verified revenue|Needs attention/),
  ).toBeNull();
  expect(screen.getByText('3 pending')).toBeTruthy();
  expect(screen.getByText('4 failed')).toBeTruthy();
  expect(screen.getByText('3 in 24h')).toBeTruthy();
});

it('does not display an unsafe legacy total when currency buckets are absent', async () => {
  paidTotals = undefined;
  render(<Component />);
  const totals = screen.getByRole('region', {name: 'Payment totals'});
  await within(totals).findByText('32');
  expect(
    within(totals).getByText('Verified payment total').parentElement
      ?.textContent,
  ).toContain('—');
  expect(screen.queryByText('9999 ETB')).toBeNull();
});

it('opens direct transaction details and preserves verification identifiers and renewal type', async () => {
  render(<Component />);
  fireEvent.click(
    await screen.findByRole('button', {name: 'View details #17'}),
  );
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByText('Subscription renewal')).toBeTruthy();
  expect(within(dialog).getByText('test-reference-17')).toBeTruthy();
  expect(within(dialog).getByText('chapa-test-17')).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
});

it('pages the existing API and resets to page one when filtering, retaining date, type and search', async () => {
  render(<Component />);
  await screen.findByText('Page 1 of 2 · 32 transactions');
  expect(
    screen.getAllByTestId('selected-option').map(node => node.textContent),
  ).toEqual(['All statuses', 'All payment types']);
  fireEvent.click(screen.getByRole('button', {name: 'Next'}));
  await screen.findByText('Page 2 of 2 · 32 transactions');
  expect(screen.getByRole('button', {name: 'Next'})).toHaveProperty(
    'disabled',
    true,
  );
  fireEvent.change(screen.getByLabelText('From date'), {
    target: {value: '2026-12-01'},
  });
  fireEvent.change(screen.getByLabelText('To date'), {
    target: {value: '2026-12-20'},
  });
  const [status, type] = screen.getAllByRole('combobox');
  fireEvent.change(status, {target: {value: 'paid'}});
  fireEvent.change(type, {target: {value: 'subscription'}});
  expect(
    screen.getAllByTestId('selected-option').map(node => node.textContent),
  ).toEqual(['Paid', 'Subscriptions']);
  fireEvent.change(screen.getByLabelText('Search transactions'), {
    target: {value: 'test-ref'},
  });
  await waitFor(() =>
    expect(api.get).toHaveBeenCalledWith(
      '/api/v1/admin/payment-transactions?page=1&status=paid&purpose=subscription&search=test-ref&date_from=2026-12-01&date_to=2026-12-20',
      expect.objectContaining({signal: expect.any(AbortSignal)}),
    ),
  );
  await screen.findByText('Page 1 of 2 · 32 transactions');
  fireEvent.click(screen.getByRole('button', {name: 'Clear filters'}));
  await waitFor(() =>
    expect(api.get).toHaveBeenLastCalledWith(
      '/api/v1/admin/payment-health',
      expect.anything(),
    ),
  );
  expect(
    api.get.mock.calls
      .filter(([url]) => url.includes('payment-transactions'))
      .at(-1)?.[0],
  ).toBe('/api/v1/admin/payment-transactions?page=1');
});

it('shows unavailable totals and offers retry after an activity request fails', async () => {
  const original = api.get.getMockImplementation()!;
  api.get.mockImplementationOnce(async () => {
    throw new Error('Failed to load');
  });
  render(<Component />);
  await screen.findByText('Payment activity unavailable');
  const totals = screen.getByRole('region', {name: 'Payment totals'});
  expect(within(totals).getAllByText('—')).toHaveLength(5);
  expect(screen.queryByText('No Chapa transactions yet')).toBeNull();
  api.get.mockImplementation(original);
  fireEvent.click(screen.getByRole('button', {name: 'Refresh'}));
  await screen.findByText('Page 1 of 2 · 32 transactions');
});

it('keeps an empty currency summary neutral rather than inventing an ETB amount', async () => {
  paidTotals = {};
  render(<Component />);
  const totals = screen.getByRole('region', {name: 'Payment totals'});
  await within(totals).findByText('32');
  expect(
    within(totals).getByText('Verified payment total').parentElement
      ?.textContent,
  ).toContain('—');
  expect(screen.queryByText('0 ETB')).toBeNull();
});
