/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import userEvent from '@testing-library/user-event';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {Component as CreatorWithdrawalsPage} from './creator-withdrawals-page';

const mockApiClient = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@common/http/query-client', () => ({
  apiClient: mockApiClient,
}));

// The tab title is covered by dashboard-section-header-consistency.test.ts;
// these DOM tests render the page without the settings provider.
vi.mock('@common/seo/static-page-title', () => ({
  StaticPageTitle: () => null,
}));

vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => <span>{message}</span>,
}));

vi.mock('@ui/i18n/formatted-currency', () => ({
  FormattedCurrency: ({value, currency}: {value: number; currency: string}) => (
    <span>{value.toFixed(2)} {currency}</span>
  ),
}));

vi.mock('@ui/i18n/formatted-date', () => ({
  FormattedDate: ({date}: {date: string}) => <span>{date}</span>,
}));

vi.mock('react-router', () => ({
  Link: ({to, children, ...props}: any) => <a href={to} {...props}>{children}</a>,
}));

// jsdom does not implement the Web Animations API used by Base UI ScrollArea.
if (typeof Element.prototype.getAnimations !== 'function') {
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value: () => [],
  });
}

describe('CreatorWithdrawalsPage', () => {
  const mockSummary = {
    gross_sales_cents: 100000,
    creator_earnings_cents: 90000,
    available_for_payout_cents: 50000,
    held_earnings_cents: 20000,
    reserved_payout_cents: 10000,
    paid_out_cents: 15000,
    lifetime_earnings_cents: 90000,
    minimum_withdrawal_cents: 100,
    payout_hold_days: 0,
    currency: 'ETB',
  };

  const mockPayouts = [
    {
      id: 101,
      amount_cents: 12000,
      currency: 'ETB',
      status: 'requested',
      account_holder_snapshot: 'Nathnael Snapshot',
      masked_destination: '•••• 1234',
      payout_method_label: 'Telebirr (•••• 1234)',
      withdrawal_method_name: 'Telebirr',
      created_at: '2026-11-15T12:00:00Z',
      paid_at: null,
      rejection_reason: null,
      activities: [
        {id: 1, action: 'requested', note: 'Created withdrawal request', created_at: '2026-11-15T12:00:00Z'},
      ],
    },
    {
      id: 100,
      amount_cents: 25000,
      currency: 'ETB',
      status: 'paid',
      payout_method_label: 'CBE (•••• 5678)',
      withdrawal_method_name: 'Commercial Bank of Ethiopia',
      created_at: '2026-11-10T10:00:00Z',
      paid_at: '2026-11-11T14:00:00Z',
      rejection_reason: null,
    },
  ];

  const mockDestinations = [
    {
      id: 1,
      type: 'telebirr',
      bank_code: 'telebirr',
      bank_enabled: true,
      bank_name: 'Telebirr',
      account_holder: 'Nathnael',
      destination: '+251911223344',
      account_number_last_four: '3344',
      display_label: 'Telebirr (•••• 3344)',
      status: 'active',
      approved_at: '2026-11-15T12:00:00Z',
      withdrawal_method: {code: 'telebirr', is_active: true, minimum_amount_cents: 0, maximum_amount_cents: 30000},
      is_active: true,
      is_default: true,
    },
    {
      id: 2,
      type: 'cbe',
      bank_code: 'cbe',
      bank_enabled: true,
      bank_name: 'Commercial Bank of Ethiopia',
      account_holder: 'Nathnael',
      destination: '1000123456789',
      account_number_last_four: '6789',
      display_label: 'CBE (•••• 6789)',
      status: 'active',
      approved_at: '2026-11-15T12:00:00Z',
      withdrawal_method: {code: 'bank_transfer', is_active: true, minimum_amount_cents: 15000, maximum_amount_cents: 18000},
      is_active: true,
      is_default: false,
    },
  ];

  beforeEach(() => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') {
        return Promise.resolve({data: {summary: mockSummary}});
      }
      if (url.startsWith('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: mockPayouts, total: 2, per_page: 25, current_page: 1}});
      }
      if (url === '/api/v1/items/payout-methods') {
        return Promise.resolve({data: {data: mockDestinations}});
      }
      return Promise.reject(new Error(`Unexpected url: ${url}`));
    });
    mockApiClient.post.mockResolvedValue({data: {status: 'success'}});
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  const renderPage = () =>
    render(
      <DashboardLayoutContextProvider name="test">
        {() => <CreatorWithdrawalsPage />}
      </DashboardLayoutContextProvider>,
    );

  it('renders the balance summary with the correct monetary values and labels', async () => {
    renderPage();

    expect(await screen.findByText('Available balance')).toBeTruthy();
    expect(screen.getByText('500.00 ETB')).toBeTruthy();

    expect(screen.getByText('Held earnings')).toBeTruthy();
    expect(screen.getByText('200.00 ETB')).toBeTruthy();

    expect(screen.getByText('Pending withdrawals')).toBeTruthy();
    expect(screen.getByText('100.00 ETB')).toBeTruthy();

    expect(screen.getByText('Paid out')).toBeTruthy();
    expect(screen.getByText('150.00 ETB')).toBeTruthy();
  });

  it('explains a reconciliation mismatch only when requesting a withdrawal and blocks zero funds', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') {
        return Promise.resolve({data: {summary: {
          ...mockSummary,
          available_for_payout_cents: 0,
          balance_reconciliation_required: true,
        }}});
      }
      if (url.includes('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: mockPayouts}});
      }
      if (url === '/api/v1/items/payout-methods') {
        return Promise.resolve({data: {data: mockDestinations}});
      }
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    renderPage();
    expect(await screen.findByText('0.00 ETB')).toBeTruthy();
    const message = 'Some earnings are still being verified. You can withdraw only your available balance.';
    expect(screen.queryByText(message)).toBeNull();
    const button = screen.getByRole('button', {name: /Request withdrawal/i});
    expect(button).toHaveProperty('disabled', false);
    fireEvent.click(button);
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.getByText('No withdrawable balance')).toBeTruthy();
    expect(screen.getByRole('button', {name: /Confirm withdrawal/i})).toHaveProperty('disabled', true);
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('explains held earnings and permits inspecting withdrawal readiness without submitting zero funds', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') {
        return Promise.resolve({data: {summary: {
          ...mockSummary,
          available_for_payout_cents: 0,
          held_earnings_cents: 90000,
        }}});
      }
      if (url.startsWith('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: []}});
      }
      if (url === '/api/v1/items/payout-methods') {
        return Promise.resolve({data: {data: mockDestinations}});
      }
      return Promise.reject(new Error('Unexpected endpoint'));
    });

    renderPage();
    expect(await screen.findByText('Held earnings')).toBeTruthy();
    expect(screen.getByText('900.00 ETB')).toBeTruthy();
    const heldMessage = 'Held earnings become available after the payout hold and reconciliation.';
    expect(screen.queryByText(heldMessage)).toBeNull();
    expect(screen.queryByText('Review Orders & Sales')).toBeNull();

    fireEvent.click(screen.getByRole('button', {name: /Request withdrawal/i}));
    expect(await screen.findByText('No withdrawable balance')).toBeTruthy();
    expect(screen.getByText(heldMessage)).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Review Orders & Sales'}).getAttribute('href'))
      .toBe('/dashboard/orders');
    expect(screen.getByRole('button', {name: /Confirm withdrawal/i})).toHaveProperty('disabled', true);
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('explains that a default Telebirr account still needs administrator approval', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') {
        return Promise.resolve({data: {summary: mockSummary}});
      }
      if (url.startsWith('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: []}});
      }
      if (url === '/api/v1/items/payout-methods') {
        return Promise.resolve({data: {data: [{
          ...mockDestinations[0],
          status: 'pending_verification',
          approved_at: null,
        }]}});
      }
      return Promise.reject(new Error('Unexpected endpoint'));
    });

    renderPage();
    const approvalMessage = 'Your payout account must be approved by an administrator and its provider enabled.';
    expect(await screen.findByText('No withdrawals yet')).toBeTruthy();
    expect(screen.queryByText(approvalMessage)).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: /Request withdrawal/i}));
    expect(await screen.findByText('No approved payout account')).toBeTruthy();
    expect(screen.getByText(approvalMessage)).toBeTruthy();
    expect(screen.queryByRole('button', {name: /Confirm withdrawal/i})).toBeNull();
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('honors the configured platform minimum even when a method allows less', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') return Promise.resolve({data: {summary: {...mockSummary, available_for_payout_cents: 3000, minimum_withdrawal_cents: 5000}}});
      if (url.includes('/api/v1/items/payout-requests')) return Promise.resolve({data: {data: []}});
      if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: mockDestinations}});
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    renderPage();
    const minimumMessage = 'The available balance is below the required minimum withdrawal.';
    expect(await screen.findByText('No withdrawals yet')).toBeTruthy();
    expect(screen.queryByText(minimumMessage)).toBeNull();
    fireEvent.click(screen.getByRole('button', {name: /Request withdrawal/i}));
    expect(await screen.findByText(minimumMessage)).toBeTruthy();
    expect((screen.getByLabelText(/Withdrawal amount/i) as HTMLInputElement).min).toBe('50');
    expect(screen.getByRole('button', {name: /Confirm withdrawal/i})).toHaveProperty('disabled', true);
  });

  it('renders withdrawal history with status badges and destination labels', async () => {
    renderPage();

    expect(await screen.findByText('#101')).toBeTruthy();
    expect(screen.getByText('Telebirr (•••• 1234)')).toBeTruthy();
    expect(screen.getByText('Requested')).toBeTruthy();

    expect(screen.getByText('#100')).toBeTruthy();
    expect(screen.getByText('CBE (•••• 5678)')).toBeTruthy();
    expect(screen.getByText('Paid')).toBeTruthy();
  });

  it('opens request withdrawal modal and submits request', async () => {
    renderPage();

    const requestBtn = await screen.findByRole('button', {name: /Request withdrawal/i});
    fireEvent.click(requestBtn);

    expect(screen.getByText('Minimum withdrawal')).toBeTruthy();
    const minField = screen.getByLabelText(/Withdrawal amount/i) as HTMLInputElement;
    expect(minField.min).toBe('1');
    expect(minField.max).toBe('300');

    const destinationSelect = screen.getByRole('combobox', {name: 'Destination account'});
    expect(destinationSelect.textContent).toContain('Telebirr (•••• 3344)');

    const amountInput = screen.getByLabelText(/Withdrawal amount/i) as HTMLInputElement;
    fireEvent.change(amountInput, {target: {value: '200'}});

    const submitBtn = screen.getByRole('button', {name: /Confirm withdrawal/i});
    await waitFor(() => expect(submitBtn).toHaveProperty('disabled', false));
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/items/payout-requests', {
        amount_cents: 20000,
        payout_method_id: 1,
      });
    });
  });

  it('selects the approved default Dashen account and also offers the enabled wallet', async () => {
    const dashen = {
      ...mockDestinations[1], bank_code: 'dashen', display_label: 'Dashen Bank (•••• 0011)', is_default: true,
    };
    mockApiClient.get
      .mockResolvedValueOnce({data: {summary: mockSummary}})
      .mockResolvedValueOnce({data: {data: []}})
      .mockResolvedValueOnce({data: {data: [
        {...mockDestinations[0], is_default: false},
        dashen,
        {...mockDestinations[1], id: 3, bank_enabled: false},
      ]}});

    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /Request withdrawal/i}));
    const select = screen.getByRole('combobox', {name: 'Destination account'});
    expect(select.textContent).toContain('Dashen Bank');
    await userEvent.click(select);
    expect(await screen.findAllByRole('option')).toHaveLength(3);
    await waitFor(() => expect(screen.getByRole('option', {name: /Dashen Bank/}).getAttribute('aria-disabled')).not.toBe('true'));
    await userEvent.click(screen.getByRole('option', {name: /Dashen Bank/}));
    fireEvent.click(screen.getByRole('button', {name: /Confirm withdrawal/i}));
    await waitFor(() => expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/items/payout-requests', {
      amount_cents: 18000, payout_method_id: dashen.id,
    }));
  });

  it('keeps unavailable approved accounts visible and allows an available alternative', async () => {
    mockApiClient.get.mockResolvedValueOnce({data: {summary: mockSummary}})
      .mockResolvedValueOnce({data: {data: []}})
      .mockResolvedValueOnce({data: {data: mockDestinations}})
      .mockResolvedValueOnce({data: {data: [{code: 'cbe'}]}});
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /Request withdrawal/i}));
    expect(await screen.findByText('Temporarily unavailable')).toBeTruthy();
    expect(screen.getByRole('button', {name: /Confirm withdrawal/i})).toHaveProperty('disabled', true);
    await userEvent.click(screen.getByRole('combobox', {name: 'Destination account'}));
    await userEvent.click(await screen.findByRole('option', {name: /CBE/}));
    fireEvent.change(screen.getByLabelText(/Withdrawal amount/i), {target: {value: '160'}});
    fireEvent.click(screen.getByRole('button', {name: /Confirm withdrawal/i}));
    await waitFor(() => expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/items/payout-requests', {
      amount_cents: 16000, payout_method_id: 2,
    }));
  });

  it('preserves approved accounts and blocks new requests when the catalog is unknown', async () => {
    mockApiClient.get.mockResolvedValueOnce({data: {summary: mockSummary}})
      .mockResolvedValueOnce({data: {data: []}})
      .mockResolvedValueOnce({data: {data: mockDestinations}})
      .mockRejectedValueOnce(new Error('Provider down'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /Request withdrawal/i}));
    expect(await screen.findByText('Payout availability could not be verified. Please try again shortly.')).toBeTruthy();
    expect(screen.getAllByText('Availability unknown')).toHaveLength(2);
    expect(screen.getByRole('button', {name: /Confirm withdrawal/i})).toHaveProperty('disabled', true);
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('rechecks invalid and empty catalogs without changing the selected account', async () => {
    mockApiClient.get.mockResolvedValueOnce({data: {summary: mockSummary}})
      .mockResolvedValueOnce({data: {data: []}})
      .mockResolvedValueOnce({data: {data: mockDestinations}})
      .mockResolvedValueOnce({data: {data: null}})
      .mockResolvedValueOnce({data: {data: [null]}})
      .mockResolvedValueOnce({data: {data: [{}]}})
      .mockResolvedValueOnce({data: {data: []}})
      .mockResolvedValueOnce({data: {data: [{code: 'telebirr'}]}});
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /Request withdrawal/i}));
    const confirm = screen.getByRole('button', {name: /Confirm withdrawal/i});
    const unknown = 'Payout availability could not be verified. Please try again shortly.';
    expect(await screen.findByText(unknown)).toBeTruthy();
    for (let attempt = 0; attempt < 2; attempt++) {
      fireEvent.click(screen.getByRole('button', {name: 'Refresh availability'}));
      expect(await screen.findByText(unknown)).toBeTruthy();
      expect(confirm).toHaveProperty('disabled', true);
    }
    fireEvent.click(screen.getByRole('button', {name: 'Refresh availability'}));
    expect(await screen.findByText('None of your approved payout accounts are currently available. Please try again later.')).toBeTruthy();
    expect(confirm).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', {name: 'Refresh availability'}));
    await waitFor(() => expect(confirm).toHaveProperty('disabled', false));
    expect(screen.getByRole('combobox', {name: 'Destination account'}).textContent).toContain('Telebirr');
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('rechecks availability after a rejected withdrawal request without resubmitting it', async () => {
    const original = mockApiClient.get.getMockImplementation()!;
    let banks = [{code: 'telebirr'}, {code: 'cbe'}];
    mockApiClient.get.mockImplementation((url: string) =>
      url === '/api/v1/items/payout-banks'
        ? Promise.resolve({data: {data: banks}})
        : original(url),
    );
    mockApiClient.post.mockRejectedValueOnce(new Error('Bank temporarily unavailable'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /Request withdrawal/i}));
    const confirm = screen.getByRole('button', {name: /Confirm withdrawal/i});
    await waitFor(() => expect(confirm).toHaveProperty('disabled', false));
    banks = [{code: 'cbe'}];
    fireEvent.click(confirm);
    const availability = screen.getByRole('list', {name: 'Payout account availability'});
    await waitFor(() => {
      const accounts = Array.from(availability.querySelectorAll('li'));
      expect(accounts.find(row => row.textContent?.includes('Telebirr'))?.textContent).toContain('Temporarily unavailable');
      expect(accounts.find(row => row.textContent?.includes('CBE'))?.textContent).toContain('Available');
      expect(confirm).toHaveProperty('disabled', true);
    });
    expect(mockApiClient.get.mock.calls.filter(([url]) => url === '/api/v1/items/payout-banks')).toHaveLength(2);
    expect(mockApiClient.post).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('combobox', {name: 'Destination account'}).textContent).toContain('Telebirr');
  });

  it('does not select accounts disabled by their shared method or lacking a catalog code', async () => {
    mockApiClient.get.mockResolvedValueOnce({data: {summary: mockSummary}})
      .mockResolvedValueOnce({data: {data: []}})
      .mockResolvedValueOnce({data: {data: [
        {...mockDestinations[0], withdrawal_method: {...mockDestinations[0].withdrawal_method, is_active: false}},
        {...mockDestinations[1], bank_code: null},
        {...mockDestinations[1], id: 3, bank_code: 'dashen', bank_enabled: false},
      ]}})
      .mockResolvedValueOnce({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /Request withdrawal/i}));
    expect(await screen.findByText('Temporarily unavailable')).toBeTruthy();
    expect(screen.getAllByText('Disabled')).toHaveLength(2);
    expect(screen.getByRole('button', {name: /Confirm withdrawal/i})).toHaveProperty('disabled', true);
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('enforces the selected approved bank method limits and caps Max accordingly', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('button', {name: /Request withdrawal/i}));
    const select = screen.getByRole('combobox', {name: 'Destination account'});
    await userEvent.click(select);
    const cbe = await screen.findByRole('option', {name: /CBE/});
    await waitFor(() => expect(cbe.getAttribute('aria-disabled')).not.toBe('true'));
    await userEvent.click(cbe);

    const amountInput = screen.getByLabelText(/Withdrawal amount/i) as HTMLInputElement;
    expect(amountInput.min).toBe('150');
    expect(amountInput.max).toBe('180');
    fireEvent.change(amountInput, {target: {value: '100'}});
    expect((screen.getByRole('button', {name: /Confirm withdrawal/i}) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', {name: 'Max'}));
    expect(amountInput.value).toBe('180.00');
    fireEvent.click(screen.getByRole('button', {name: /Confirm withdrawal/i}));

    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/items/payout-requests', {
        amount_cents: 18000,
        payout_method_id: 2,
      });
    });
  });

  it('allows cancelling a request in requested status from the details dialog', async () => {
    renderPage();

    const viewButtons = await screen.findAllByRole('button', {name: /View details/i});
    fireEvent.click(viewButtons[0]);

    const cancelBtn = await screen.findByRole('button', {name: /Cancel request/i});
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(mockApiClient.post).toHaveBeenCalledWith('/api/v1/items/payout-requests/101/cancel');
    });
  });

  it('displays empty state with link to configure payout accounts when none exist', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') {
        return Promise.resolve({data: {summary: mockSummary}});
      }
      if (url.startsWith('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: [], total: 0, per_page: 25, current_page: 1}});
      }
      if (url === '/api/v1/items/payout-methods') {
        return Promise.resolve({data: {data: []}});
      }
      return Promise.reject(new Error(`Unexpected url: ${url}`));
    });

    renderPage();

    expect(await screen.findByText('No withdrawals yet')).toBeTruthy();
    expect(screen.queryByRole('textbox', {name: 'Search withdrawals'})).toBeNull();
    expect(screen.queryByText(/receiving account|Review payout accounts/i)).toBeNull();

    const requestBtn = await screen.findByRole('button', {name: /Request withdrawal/i});
    fireEvent.click(requestBtn);

    expect(await screen.findByText('No approved payout account')).toBeTruthy();
    const configureLink = screen.getByRole('button', {name: /Configure payout accounts/i});
    expect(configureLink.getAttribute('href')).toBe('/account-settings/receiving-accounts');
  });

  it('opens details dialog when viewing a withdrawal', async () => {
    renderPage();

    const viewButtons = await screen.findAllByRole('button', {name: /View details/i});
    fireEvent.click(viewButtons[0]);

    expect(await screen.findByText('Withdrawal request details')).toBeTruthy();
    expect(screen.getByText('Activity timeline')).toBeTruthy();
    expect(screen.getByText('Created withdrawal request')).toBeTruthy();
    expect(screen.getAllByText('Nathnael Snapshot').length).toBeGreaterThanOrEqual(1);
  });

  it('shows verified net, fee and final paid activity for a settled withdrawal', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') return Promise.resolve({data: {summary: mockSummary}});
      if (url.startsWith('/api/v1/items/payout-requests')) return Promise.resolve({data: {data: [{
        ...mockPayouts[1],
        amount_cents: 100,
        settlement_amounts: {net_amount_cents: 98, charge_cents: 2},
        activities: [
          {id: 1, action: 'chapa_transfer_submitted', created_at: '2026-11-11T13:59:00Z'},
          {id: 'terminal-paid', action: 'paid', created_at: '2026-11-11T14:00:00Z'},
        ],
      }]}});
      if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: mockDestinations}});
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /View details/i}));
    expect(await screen.findByText('Net amount paid')).toBeTruthy();
    expect(screen.getByText('0.98 ETB')).toBeTruthy();
    expect(screen.getByText('0.02 ETB')).toBeTruthy();
    expect(screen.getByText('Payment settled')).toBeTruthy();
    expect(screen.getByText('Transfer submitted')).toBeTruthy();
    expect(screen.queryByText('provider_pending')).toBeNull();
  });

  it('renders snapshot details and falls back to masked destination in withdrawal details dialog', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') return Promise.resolve({data: {summary: mockSummary}});
      if (url.startsWith('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: [
          {
            ...mockPayouts[0],
            payout_method_label: null,
            masked_destination: '•••• 9988',
            account_holder_snapshot: 'Abebe Snapshot',
          },
        ]}});
      }
      if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: mockDestinations}});
      return Promise.reject(new Error('Unexpected endpoint'));
    });

    renderPage();
    const viewButtons = await screen.findAllByRole('button', {name: /View details/i});
    fireEvent.click(viewButtons[0]);

    expect(await screen.findByText('Withdrawal request details')).toBeTruthy();
    expect(screen.getAllByText('Abebe Snapshot').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('•••• 9988').length).toBeGreaterThanOrEqual(1);
  });

  it('renders dashes and omits account holder snapshot in details dialog when data is missing', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') return Promise.resolve({data: {summary: mockSummary}});
      if (url.startsWith('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: [
          {
            ...mockPayouts[0],
            payout_method_label: null,
            masked_destination: null,
            account_holder_snapshot: null,
          },
        ]}});
      }
      if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: mockDestinations}});
      return Promise.reject(new Error('Unexpected endpoint'));
    });

    renderPage();
    const viewButtons = await screen.findAllByRole('button', {name: /View details/i});
    fireEvent.click(viewButtons[0]);

    expect(await screen.findByText('Withdrawal request details')).toBeTruthy();
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Abebe Snapshot')).toBeNull();
    expect(screen.queryByText('Nathnael Snapshot')).toBeNull();
  });

  it('keeps bank code and account holder in details and warning badge in history', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') return Promise.resolve({data: {summary: mockSummary}});
      if (url.startsWith('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: [
          {
            ...mockPayouts[0],
            status: 'processing',
            bank_code_snapshot: 'telebirr',
            account_holder_snapshot: 'Chala Gemechu',
          },
        ]}});
      }
      if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: mockDestinations}});
      return Promise.reject(new Error('Unexpected endpoint'));
    });

    renderPage();

    expect(await screen.findByText('Processing Settlement')).toBeTruthy();
    expect(screen.queryByText('Chala Gemechu')).toBeNull();
    expect(screen.queryByText('telebirr')).toBeNull();
    const processingBadge = screen.getByText('Processing Settlement').closest('[data-slot="badge"]');
    expect(processingBadge).toBeTruthy();
    expect(processingBadge?.className).toContain('text-warning');
    fireEvent.click(screen.getByRole('button', {name: /View details/i}));
    expect(await screen.findByText('Chala Gemechu')).toBeTruthy();
    expect(screen.getByText('telebirr')).toBeTruthy();
    expect(screen.getByText('Your withdrawal has been approved and is awaiting submission to Chapa.')).toBeTruthy();
    expect(screen.queryByText('Your withdrawal has been approved and queued with our payout provider for settlement.')).toBeNull();
  });

  it('renders distinct provider status badges for in progress and queued payouts', async () => {
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') return Promise.resolve({data: {summary: mockSummary}});
      if (url.startsWith('/api/v1/items/payout-requests')) {
        return Promise.resolve({data: {data: [
          {
            ...mockPayouts[0],
            id: 201,
            status: 'processing',
            provider_status: 'processing',
          },
          {
            ...mockPayouts[0],
            id: 202,
            status: 'processing',
            provider_status: 'pending',
          },
        ]}});
      }
      if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: mockDestinations}});
      return Promise.reject(new Error('Unexpected endpoint'));
    });

    renderPage();

    expect(await screen.findByText('In progress')).toBeTruthy();
    expect(screen.getByText('Queued with provider')).toBeTruthy();
  });

  it.each([
    {providerStatus: 'processing', label: 'In progress', description: 'Your transfer has been dispatched to your beneficiary bank and is currently processing.'},
    {providerStatus: 'pending', label: 'Queued with provider', description: 'Your withdrawal has been approved and queued with our payout provider for settlement.'},
  ])('shows $providerStatus from the nested intent in the history and details', async ({providerStatus, label, description}) => {
    const payout = {
      ...mockPayouts[0],
      status: 'provider_pending',
      payout_method_label: null,
      withdrawal_method_name: null,
      bank_code_snapshot: 'telebirr',
      latest_payout_intent: {status: 'provider_pending', provider_status: providerStatus},
    };
    mockApiClient.get.mockImplementation((url: string) => {
      if (url === '/api/v1/items/payout-banks') return Promise.resolve({data: {data: [{code: 'telebirr'}, {code: 'cbe'}, {code: 'dashen'}]}});
      if (url === '/api/v1/items/sales') return Promise.resolve({data: {summary: mockSummary}});
      if (url.startsWith('/api/v1/items/payout-requests')) return Promise.resolve({data: {data: [payout]}});
      if (url === '/api/v1/items/payout-methods') return Promise.resolve({data: {data: mockDestinations}});
      return Promise.reject(new Error('Unexpected endpoint'));
    });

    renderPage();
    expect(await screen.findByText(label)).toBeTruthy();
    expect(screen.getByText('•••• 1234')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: /View details/i}));
    expect(await screen.findByText(description)).toBeTruthy();
    expect(screen.getAllByText(label)).toHaveLength(2);
    expect(screen.getAllByText('telebirr')).toHaveLength(1);
    expect(screen.getAllByText('•••• 1234')).toHaveLength(2);
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it.each([
    {status: 'processing', provider_status: null, latest_payout_intent: {status: 'submitted'}, description: 'Transfer submission is not yet confirmed. Linket will verify its existing reference.'},
    {status: 'processing', provider_status: null, latest_payout_intent: {status: 'provider_pending'}, description: 'Your withdrawal has been approved and queued with our payout provider for settlement.'},
    {status: 'processing', provider_status: 'pending', latest_payout_intent: null, description: 'Your withdrawal has been approved and queued with our payout provider for settlement.'},
  ])('reports the actual transfer state in details', async ({description, ...state}) => {
    mockApiClient.get.mockResolvedValueOnce({data: {summary: mockSummary}})
      .mockResolvedValueOnce({data: {data: [{...mockPayouts[0], ...state}]}})
      .mockResolvedValueOnce({data: {data: mockDestinations}});
    renderPage();
    fireEvent.click(await screen.findByRole('button', {name: /View details/i}));
    expect(await screen.findByText(description)).toBeTruthy();
    expect(mockApiClient.post).not.toHaveBeenCalled();
  });

  it('uses an Orders-style scrollable table with sticky w-12 actions and filters', async () => {
    renderPage();

    const table = await screen.findByRole('table', {name: 'Withdrawal history'});
    const scrollRegion = screen.getByRole('region', {name: 'Scrollable withdrawal history table'});
    expect(scrollRegion.contains(table)).toBe(true);
    expect(scrollRegion.className).toContain('overflow-x-auto');
    const actionCell = screen.getAllByRole('button', {name: 'View details'})[0].closest('td');
    expect(actionCell?.className).toContain('sticky');
    expect(actionCell?.className).toContain('w-12');

    const searchInput = screen.getByRole('textbox', {name: 'Search withdrawals'});
    expect(searchInput.getAttribute('placeholder')).toBe('Search this page');
    expect(screen.queryByText('Search and status filters apply to this page.')).toBeNull();
    fireEvent.change(searchInput, {target: {value: 'Telebirr'}});
    expect(screen.getByText('#101')).toBeTruthy();
    expect(screen.queryByText('#100')).toBeNull();

    fireEvent.change(searchInput, {target: {value: 'nonexistent'}});
    expect(screen.getByText('No withdrawals on this page match your filters')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', {name: 'Clear filters'}));
    expect(screen.getByText('#100')).toBeTruthy();
    expect(screen.getByText('#101')).toBeTruthy();
  });

  it('keeps the scrollable table with pinned eye action on mobile viewports', async () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (query: string) => ({
        matches: query === '(max-width: 768px)',
        media: query,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
    });

    try {
      renderPage();

      const table = await screen.findByRole('table', {name: 'Withdrawal history'});
      const scrollRegion = screen.getByRole('region', {name: 'Scrollable withdrawal history table'});
      expect(scrollRegion.contains(table)).toBe(true);
      expect(scrollRegion.className).toContain('overflow-x-auto');
      expect(screen.queryByRole('list', {name: 'Withdrawal history'})).toBeNull();
      expect(screen.getAllByRole('button', {name: 'View details'})[0].closest('td')?.className).toContain('sticky');
      expect(screen.getAllByRole('button', {name: 'View details'})[0].closest('td')?.className).toContain('w-12');
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });
});
