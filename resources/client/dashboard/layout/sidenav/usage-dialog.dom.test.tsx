/** @vitest-environment jsdom */
import {cleanup, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import type {ReactNode} from 'react';
import {SubscriptionSchedule, UsageGrid} from './usage-dialog';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  useUsage: vi.fn(),
}));

vi.mock('@app/dashboard/use-usage', () => ({
  useUsage: mocks.useUsage,
}));
vi.mock('@common/auth/use-auth', () => ({
  useAuth: mocks.useAuth,
}));
vi.mock('@app/dashboard/layout/sidenav/upgrade-button', () => ({
  UpgradeButton: () => null,
}));
vi.mock('@common/billing/upgrade/no-permission-button', () => ({
  useShouldShowUpgradeMessage: () => false,
}));
vi.mock('@shadcn/badge/badge', () => ({
  Badge: ({children}: {children: ReactNode}) => <span>{children}</span>,
}));
vi.mock('@shadcn/meter/meter', () => ({
  Meter: ({children}: {children: ReactNode}) => <div>{children}</div>,
  MeterLabel: ({children}: {children: ReactNode}) => <span>{children}</span>,
}));
vi.mock('@ui/i18n/formatted-date', () => ({
  FormattedDate: ({date}: {date: string}) => <time>{date}</time>,
}));
vi.mock('@ui/i18n/formatted-number', () => ({
  FormattedNumber: ({value}: {value: number}) => <>{value}</>,
}));
vi.mock('@ui/i18n/trans', () => ({
  Trans: ({
    message,
    values = {},
  }: {
    message: string;
    values?: Record<string, ReactNode>;
  }) => (
    <>
      {message.split(/(:[\w]+)/g).map((part, index) =>
        part.startsWith(':') ? (
          <span key={index}>{values[part.slice(1)] ?? part}</span>
        ) : (
          part
        ),
      )}
    </>
  ),
}));

afterEach(cleanup);

beforeEach(() => {
  mocks.useAuth.mockReturnValue({user: {id: 1}});
  mocks.useUsage.mockReturnValue({isPending: false, data: makeUsageResponse()});
});

it('shows published digital items, courses, drafts, and storage usage', () => {
  render(<UsageGrid />);

  expect(screen.getByText('Published digital items')).toBeTruthy();
  expect(screen.getByText('Published courses')).toBeTruthy();
  expect(screen.getByText('Draft items')).toBeTruthy();
  expect(screen.getByText('Private storage')).toBeTruthy();
});

it('marks usage unavailable when a server field is missing', () => {
  const data = makeUsageResponse().data;
  Reflect.deleteProperty(data, 'courses');
  mocks.useUsage.mockReturnValue({isPending: false, data: {data}});

  render(<UsageGrid />);

  expect(screen.getByText('Usage unavailable')).toBeTruthy();
});

it('shows renewal and expiry dates and marks missing dates unavailable', () => {
  const pastDate = new Date(Date.now() - 86_400_000).toISOString();
  mocks.useAuth.mockReturnValue({
    user: {
      id: 1,
      subscription: {ends_at: pastDate, renews_at: '2099-01-01T00:00:00Z'},
    },
  });

  const {rerender} = render(<SubscriptionSchedule />);

  expect(screen.getByText(/Access expired/)).toBeTruthy();
  expect(screen.queryByText(/Renews/)).toBeNull();

  mocks.useAuth.mockReturnValue({
    user: {
      id: 1,
      subscription: {ends_at: null, renews_at: '2099-01-01T00:00:00Z'},
    },
  });
  rerender(<SubscriptionSchedule />);

  expect(screen.getByText(/Renews/)).toBeTruthy();

  mocks.useAuth.mockReturnValue({
    user: {id: 1, subscription: {ends_at: null, renews_at: null}},
  });
  rerender(<SubscriptionSchedule />);

  expect(screen.getByText('Renewal date unavailable')).toBeTruthy();
});

function makeUsageResponse() {
  return {
    data: {
      digital_products: {used: 4, total: 10, create: {allowed: true}},
      courses: {used: 1, total: 2},
      draft_products: {used: 2, total: 5},
      free_products: {used: 1, total: 5},
      paid_products: {used: 3, total: 5},
      storage: {used: 1024, total: 2048},
      storefronts: {used: 1, total: 1},
      tracked_events: {used: 100, total: 1000},
      workspaces: {used: 1, total: 1},
    },
  };
}
