import {describe, expect, it} from 'vitest';
import {formatPayoutDate, payoutActivityLabel} from './payout-presentation';

describe('payout presentation', () => {
  it('formats known lifecycle labels and unfamiliar action names', () => {
    expect(payoutActivityLabel('requested')).toBe('Withdrawal requested');
    expect(payoutActivityLabel('processing')).toBe('Approved for processing');
    expect(payoutActivityLabel('chapa_transfer_submitted')).toBe('Transfer submitted');
    expect(payoutActivityLabel('paid')).toBe('Payment settled');
    expect(payoutActivityLabel('rejected')).toBe('Withdrawal rejected');
    expect(payoutActivityLabel('cancelled')).toBe('Withdrawal cancelled');
    expect(payoutActivityLabel('provider_retry_scheduled')).toBe('provider retry scheduled');
  });

  it('renders equivalent timezone-aware instants identically and leaves unknown times blank', () => {
    expect(formatPayoutDate('2026-12-04T17:39:48Z')).toBe(formatPayoutDate('2026-12-04T20:39:48+03:00'));
    expect(formatPayoutDate(null)).toBe('—');
    expect(formatPayoutDate(undefined)).toBe('—');
  });
});
