/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {afterEach, expect, it, vi} from 'vitest';
import {
  adminWithdrawalsColumns,
  WithdrawalActionsButton,
} from './admin-withdrawals-datatable-columns';

vi.mock('@ui/i18n/trans', () => ({
  Trans: ({message}: {message: string}) => message,
}));
vi.mock('@ui/i18n/format-money', () => ({formatMoney: vi.fn()}));
vi.mock('@ui/i18n/formatted-date', () => ({FormattedDate: () => null}));
vi.mock('@shadcn/table/utils/sortable-header', () => ({
  SortableHeader: 'span',
}));

afterEach(cleanup);

it('exposes the existing review route in the first column rather than hiding it at the end of a wide table', () => {
  expect(adminWithdrawalsColumns[0].id).toBe('id');
  expect(adminWithdrawalsColumns.some(column => column.id === 'actions')).toBe(
    false,
  );
  render(
    <MemoryRouter>
      <WithdrawalActionsButton
        payout={{
          id: 7,
          amount_cents: 10000,
          currency: 'ETB',
          status: 'requested',
          created_at: '2026-12-30',
        }}
      />
    </MemoryRouter>,
  );
  const review = screen.getByRole('link', {name: 'Review withdrawal #7'});
  expect(review.getAttribute('href')).toBe('/admin/withdrawals/7/review');
  expect(review.textContent).toBe('#7Review');
});
