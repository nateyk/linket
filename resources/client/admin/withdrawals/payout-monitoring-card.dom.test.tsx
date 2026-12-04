/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {PayoutMonitoringCard} from './payout-monitoring-card';

vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => <span>{message}</span>,
}));

vi.mock('@ui/i18n/format-money', () => ({
  formatMoney: (amount: number, currency: string) => `${(amount / 100).toFixed(2)} ${currency}`,
}));

describe('PayoutMonitoringCard', () => {
  afterEach(cleanup);

  it('shows escalation and sanitized retry evidence without a resend action', () => {
    render(<PayoutMonitoringCard monitoring={{
      health: 'needs_review',
      merchant_mode: 'live',
      verification_failures: 3,
      next_verification_at: '2026-12-04T14:00:00Z',
      events: [{
        id: 1, source: 'scheduler', outcome: 'unconfirmed',
        intent_status: 'provider_pending', error_code: 'rate_limited',
        http_status: 429, approved_amount_cents: 100, currency: 'ETB',
        created_at: '2026-12-04T13:00:00Z',
      }],
    }} />);
    expect(screen.getByRole('status').textContent).toContain('do not resend');
    expect(screen.getByText('live')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('rate_limited · HTTP 429')).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows terminal fee evidence and no escalation', () => {
    render(<PayoutMonitoringCard monitoring={{
      health: 'inactive', merchant_mode: 'test', verification_failures: 0,
      events: [{
        id: 2, source: 'settlement', outcome: 'paid', intent_status: 'successful',
        approved_amount_cents: 500, provider_amount_cents: 490, provider_charge_cents: 10,
        currency: 'ETB', created_at: '2026-12-04T13:00:00Z',
      }],
    }} />);
    expect(screen.getByText(/4.90 ETB/)).toBeTruthy();
    expect(screen.getByText(/0.10 ETB/)).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows verification errors without an HTTP status', () => {
    render(<PayoutMonitoringCard monitoring={{
      health: 'pending', verification_failures: 1, events: [{
        id: 3, source: 'scheduler', outcome: 'unconfirmed',
        intent_status: 'submitted', error_code: 'connection_error',
        http_status: null, approved_amount_cents: 100, currency: 'ETB',
        created_at: '2026-12-04T13:00:00Z',
      }],
    }} />);
    expect(screen.getByText('connection_error')).toBeTruthy();
    expect(screen.queryByText(/HTTP/)).toBeNull();
  });

  it('does not invent legacy evidence', () => {
    render(<PayoutMonitoringCard monitoring={{health: 'pending', verification_failures: 0, events: []}} />);
    expect(screen.getByText('Unknown (legacy)')).toBeTruthy();
    expect(screen.getByText('No provider audit events recorded yet.')).toBeTruthy();
  });
});
