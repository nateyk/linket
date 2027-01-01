/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {Component} from './admin-financial-settings-page';

const api = vi.hoisted(() => ({get: vi.fn(), post: vi.fn(), put: vi.fn()}));
vi.mock('@common/http/query-client', () => ({apiClient: api}));
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => <span>{message}</span>}));
vi.mock('@ui/i18n/format-money', () => ({formatMoney: (cents: number) => String(cents / 100)}));
vi.mock('react-router', () => ({Link: ({to, children}: any) => <a href={to}>{children}</a>}));

const merchant = {
  active_mode: 'test', api_version: 'v1', checkout_enabled: true, subscription_payments_enabled: true,
  live_switch_allowed: true, live_payouts_enabled: false,
  profiles: {
    test: {mode: 'test', configured: true, webhook_configured: true, approval_configured: true, public_key_masked: '••••1234'},
    live: {mode: 'live', configured: true, webhook_configured: true, approval_configured: true, public_key_masked: '••••5678'},
  },
  in_flight: {storefront_orders: 0, provider_payouts: 0},
  webhook_url: 'https://example.test/billing/chapa/webhook',
  transfer_approval_url: 'https://example.test/api/v1/chapa/transfer-approval',
};

describe('Admin Chapa environment controls', () => {
  beforeEach(() => {
    api.get.mockImplementation((url: string) => {
      if (url.endsWith('/chapa/environments')) return Promise.resolve({data: {data: merchant}});
      if (url.endsWith('/chapa-payout-readiness')) return Promise.resolve({data: {data: {
        mode: 'test', enabled: true, approval_configured: true, webhook_configured: true,
        approval_url: merchant.transfer_approval_url, admin_step_up_required: false,
      }}});
      if (url.endsWith('/withdrawal-methods')) return Promise.resolve({data: {data: []}});
      if (url.endsWith('/chapa-payout-destinations')) return Promise.resolve({data: {data: [
        {code: 'awash', name: 'Awash Bank', type: 'bank_transfer', method: 'bank_transfer',
          provider_available: true, provider_bank_id: 656, admin_enabled: true, enabled: true},
        {code: 'boa', name: 'Bank of Abyssinia', type: 'bank_transfer', method: 'bank_transfer',
          provider_available: true, provider_bank_id: 347, admin_enabled: true, enabled: true},
        {code: 'yaya', name: 'YaYaWallet', type: 'yaya', method: 'yaya',
          provider_available: false, provider_bank_id: null, admin_enabled: true, enabled: false},
      ]}});
      if (url.endsWith('/payout-policy')) return Promise.resolve({data: {data: {payout_hold_days: 0, minimum_payout_cents: 100}}});
      if (url.endsWith('/financial-summary')) return Promise.resolve({data: {data: {
        ledger_audit: {is_balanced: true, total_debits_cents: 0, total_credits_cents: 0,
          clearing_balance_cents: 0, total_creator_liabilities_cents: 0,
          platform_commission_cents: 0, total_disbursed_cents: 0,
          negative_balances_count: 0, issues_count: 0},
        pending_action_counts: {stale_payment_attempts: 0, stale_payout_intents: 0,
          matured_escrow_orders: 0, deficit_creators: 0},
      }}});
      throw Error('Unexpected request ' + url);
    });
    api.put.mockImplementation((url: string, payload: unknown) => Promise.resolve({data: {data: url.endsWith('/payout-policy') ? payload : merchant}}));
    api.post.mockResolvedValue({data: {data: merchant}});
  });

  afterEach(() => { cleanup(); vi.clearAllMocks(); });
  const view = () => render(<DashboardLayoutContextProvider name="admin">{() => <Component />}</DashboardLayoutContextProvider>);

  it('renders separate TEST and LIVE credentials and a paused/live safety explanation', async () => {
    view();
    expect(await screen.findByText('Platform Chapa environments')).toBeTruthy();
    expect(screen.getByRole('button', {name: /TEST \(active\)/})).toBeTruthy();
    expect(screen.getByText('Controlled checkout activation')).toBeTruthy();
    expect(screen.queryByLabelText('Merchant secret key')).toBeNull();
    expect(screen.getByText('Callback URLs')).toBeTruthy();
    expect(screen.queryByText('Save transfer approval secret')).toBeNull();
  });

  it('toggles only subscription payments using the shared Chapa settings', async () => {
    api.put.mockResolvedValueOnce({data: {data: {...merchant, subscription_payments_enabled: false}}});
    view();
    const toggle = await screen.findByRole('switch', {name: 'Subscription payments'});
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle);
    await waitFor(() => expect(api.put).toHaveBeenCalledWith('/api/v1/admin/billing/chapa/subscriptions', {enabled: false}));
    await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'));
    expect(screen.getByText('Checkout enabled')).toBeTruthy();
  });

  it('selects LIVE without activating checkout, and requires typed confirmation', async () => {
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('button', {name: 'LIVE'}));
    expect(screen.getByRole('button', {name: 'Edit credentials'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: 'Switch to LIVE'}));
    expect(screen.getByText(/Type/).textContent).toContain('SWITCH TO LIVE');
    expect(screen.getByRole('button', {name: 'Confirm'}).hasAttribute('disabled')).toBe(true);
    expect(api.post).not.toHaveBeenCalled();
  });


  it('saves only entered LIVE credentials and clears secret inputs after success', async () => {
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('button', {name: 'LIVE'}));
    fireEvent.click(screen.getByRole('button', {name: 'Edit credentials'}));
    fireEvent.change(screen.getByLabelText('Public key'), {target: {value: 'CHAPUBK-fixture-live'}});
    fireEvent.change(screen.getByLabelText('Merchant secret key'), {target: {value: 'CHASECK-fixture-live'}});
    fireEvent.click(screen.getByRole('button', {name: 'Save LIVE configuration'}));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith(
      '/api/v1/admin/billing/chapa/environments/live',
      {public_key: 'CHAPUBK-fixture-live', secret_key: 'CHASECK-fixture-live'},
    ));
    expect(await screen.findByText(/credentials stored securely/)).toBeTruthy();
    expect((screen.getByLabelText('Merchant secret key') as HTMLInputElement).value).toBe('');
  });

  it('pauses enabled checkout without changing merchant environment', async () => {
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('button', {name: 'Pause checkout'}));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/v1/admin/billing/chapa/pause'));
    expect(await screen.findByText(/Existing orders and payouts were not modified/)).toBeTruthy();
  });

  it('does not switch merchant mode until password and typed phrase match', async () => {
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('button', {name: 'LIVE'}));
    fireEvent.click(screen.getByRole('button', {name: 'Switch to LIVE'}));
    fireEvent.change(screen.getByLabelText('Confirmation phrase'), {target: {value: 'SWITCH TO LIVE'}});
    expect(screen.getByRole('button', {name: 'Confirm'}).hasAttribute('disabled')).toBe(true);
    fireEvent.change(screen.getByLabelText('Administrator password'), {target: {value: 'unit-admin-password'}});
    fireEvent.click(screen.getByRole('button', {name: 'Confirm'}));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/api/v1/admin/billing/chapa/activate',
      {mode: 'live', confirmation: 'SWITCH TO LIVE', admin_password: 'unit-admin-password'},
    ));
    expect(await screen.findByText(/Checkout is paused until separately enabled/)).toBeTruthy();
  });

  it('resumes active LIVE checkout with payouts enabled after confirmation', async () => {
    api.get.mockResolvedValueOnce({data: {data: {...merchant, active_mode: 'live', checkout_enabled: false, live_payouts_enabled: true}}});
    view();
    const enable = await screen.findByRole('button', {name: 'Enable LIVE checkout'});
    expect(enable.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByText(/CHAPA_V1_PAYOUTS_ENABLED/)).toBeNull();
    fireEvent.click(enable);
    expect(screen.getByRole('button', {name: 'Confirm'}).hasAttribute('disabled')).toBe(true);
    fireEvent.change(screen.getByLabelText('Confirmation phrase'), {target: {value: 'ENABLE LIVE CHECKOUT'}});
    fireEvent.change(screen.getByLabelText('Administrator password'), {target: {value: 'unit-admin-password'}});
    fireEvent.click(screen.getByRole('button', {name: 'Confirm'}));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/api/v1/admin/billing/chapa/enable',
      {confirmation: 'ENABLE LIVE CHECKOUT', admin_password: 'unit-admin-password'},
    ));
  });

  it('still blocks switching to LIVE while live payouts are enabled', async () => {
    api.get.mockResolvedValueOnce({data: {data: {...merchant, live_payouts_enabled: true}}});
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('button', {name: 'LIVE'}));
    expect(screen.getByRole('button', {name: 'Switch to LIVE'}).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/CHAPA_V1_PAYOUTS_ENABLED/)).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });

  it('does not block same-mode checkout activation merely because records are unresolved', async () => {
    api.get.mockResolvedValueOnce({data: {data: {...merchant, checkout_enabled: false, in_flight: {storefront_orders: 3}}}});
    view();
    const enable = await screen.findByRole('button', {name: 'Enable TEST checkout'});
    expect(enable.hasAttribute('disabled')).toBe(false);
    fireEvent.click(enable);
    expect(screen.getByLabelText('Administrator password')).toBeTruthy();
  });

  it('shows credential rotation blockers only in the credential editor', async () => {
    api.get.mockResolvedValueOnce({data: {data: {...merchant, in_flight: {storefront_orders: 3}}}});
    view();
    fireEvent.click(await screen.findByRole('button', {name: 'Edit credentials'}));
    expect(screen.getByText(/3 unresolved payment\/withdrawal records must be resolved before editing/)).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Save TEST configuration'}).hasAttribute('disabled')).toBe(true);
  });

  it('loads and saves actual payout hold days and minimum withdrawal amount', async () => {
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('tab', {name: /Commissions & policy/}));
    const hold = await screen.findByLabelText('Earnings hold (days)') as HTMLInputElement;
    const minimum = screen.getByLabelText('Minimum withdrawal (ETB)') as HTMLInputElement;
    expect(hold.value).toBe('0');
    expect(minimum.value).toBe('1.00');
    fireEvent.change(hold, {target: {value: '2'}});
    fireEvent.change(minimum, {target: {value: '50'}});
    fireEvent.click(screen.getByRole('button', {name: 'Save payout policy'}));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith(
      '/api/v1/admin/marketplace/payout-policy', {payout_hold_days: 2, minimum_payout_cents: 5000},
    ));
  });

  it('shows Chapa banks individually and allows disabling a supported bank', async () => {
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('tab', {name: 'Payout methods'}));
    expect(await screen.findByText('Awash Bank')).toBeTruthy();
    expect(screen.getByText('Bank of Abyssinia')).toBeTruthy();
    expect(screen.getByText('YaYaWallet')).toBeTruthy();
    expect(screen.getByText(/Chapa ID 656/)).toBeTruthy();
    const unavailableWallet = screen.getByRole('switch', {name: 'YaYaWallet payouts'});
    expect(unavailableWallet.hasAttribute('data-disabled') || unavailableWallet.hasAttribute('disabled')).toBe(true);
    expect(unavailableWallet.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('Temporarily unavailable at Chapa')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', {name: 'Awash Bank payouts'}));
    await waitFor(() => expect(api.put).toHaveBeenCalledWith(
      '/api/v1/admin/financial/chapa-payout-destinations/awash', {enabled: false},
    ));
    expect(screen.queryByText('Manage provider limits')).toBeNull();
  });

  it('distinguishes an unknown catalog from a disabled configuration', async () => {
    const original = api.get.getMockImplementation()!;
    api.get.mockImplementation((url: string) => url.endsWith('/chapa-payout-destinations')
      ? Promise.resolve({data: {provider_unavailable: true, data: [
        {code: 'awash', name: 'Awash Bank', method: 'bank_transfer', provider_available: false, admin_enabled: true, enabled: false},
      ]}})
      : original(url));
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('tab', {name: 'Payout methods'}));
    expect(await screen.findByText('Availability unknown')).toBeTruthy();
    expect(screen.getByRole('switch', {name: 'Awash Bank payouts'}).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('button', {name: 'Refresh availability'})).toBeTruthy();
    expect(api.put).not.toHaveBeenCalled();
  });

  it('marks previously loaded providers unknown after a failed refresh and recovers on retry', async () => {
    const original = api.get.getMockImplementation()!;
    let mode: 'available' | 'error' = 'available';
    api.get.mockImplementation((url: string) => {
      if (url.endsWith('/chapa-payout-destinations') && mode === 'error') return Promise.reject(new Error('Provider timeout'));
      return original(url);
    });
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('tab', {name: 'Payout methods'}));
    expect(await screen.findAllByText('Available at Chapa')).toHaveLength(2);
    mode = 'error';
    fireEvent.click(screen.getByRole('button', {name: 'Refresh availability'}));
    expect(await screen.findAllByText('Availability unknown')).toHaveLength(3);
    expect(screen.getByRole('switch', {name: 'Awash Bank payouts'}).getAttribute('aria-checked')).toBe('true');
    mode = 'available';
    fireEvent.click(screen.getByRole('button', {name: 'Refresh availability'}));
    expect(await screen.findAllByText('Available at Chapa')).toHaveLength(2);
    expect(api.put).not.toHaveBeenCalled();
  });

  it('preserves the financial reconciliation panel', async () => {
    view();
    await screen.findByText('Platform Chapa environments');
    fireEvent.click(screen.getByRole('tab', {name: /Ledger audit & reconciliation/}));
    expect(await screen.findByText('Double-entry ledger integrity audit')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', {name: /Run reconciliation/}));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith(
      '/api/v1/admin/marketplace/reconcile', {dry_run: false},
    ));
  });
});
