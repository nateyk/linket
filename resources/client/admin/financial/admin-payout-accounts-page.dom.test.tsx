/** @vitest-environment jsdom */
import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router';
import {type PropsWithChildren} from 'react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {Component} from './admin-payout-accounts-page';

const api = vi.hoisted(() => ({get: vi.fn(), post: vi.fn()}));

vi.mock('@common/http/query-client', () => ({apiClient: api}));
vi.mock('@common/ui/dashboard/dashboard-layout', () => {
  const Section = ({children}: PropsWithChildren) => <div>{children}</div>;
  return {
    DashboardLayout: {
      MainSection: Section,
      SectionHeader: Section,
      SectionTitle: Section,
      SectionContent: Section,
      SidebarToggle: () => null,
    },
  };
});
vi.mock('@ui/i18n/trans', () => ({Trans: ({message}: {message: string}) => message}));

beforeEach(() => {
  api.get.mockResolvedValue({
    data: {
      data: [{
        id: 12,
        status: 'pending_verification',
        review_version: 7,
        account_holder: 'Example Creator',
      }],
    },
  });
  api.post.mockResolvedValue({data: {}});
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('approves the account version displayed in the review list', async () => {
  render(<MemoryRouter><Component /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', {name: 'Approve'}));

  await waitFor(() => expect(api.post).toHaveBeenCalledWith(
    '/api/v1/admin/financial/payout-accounts/12/review',
    {decision: 'approve', review_version: 7},
  ));
});

it('submits rejection guidance separately from reviewer notes', async () => {
  render(<MemoryRouter><Component /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', {name: 'Reject'}));
  fireEvent.change(screen.getByRole('textbox', {name: 'Reason (optional)'}), {
    target: {value: ' Update the account holder name. '},
  });
  fireEvent.click(screen.getByRole('button', {name: 'Reject account'}));

  await waitFor(() => expect(api.post).toHaveBeenCalledWith(
    '/api/v1/admin/financial/payout-accounts/12/review',
    {
      decision: 'reject',
      review_version: 7,
      creator_rejection_reason: 'Update the account holder name.',
    },
  ));
});

it('opens the payout account in an inbox link and clears the record filter', async () => {
  render(
    <MemoryRouter initialEntries={['/admin/payout-accounts?account=12']}>
      <Component />
    </MemoryRouter>,
  );

  await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(
    '/api/v1/admin/financial/payout-accounts',
    {params: {account: '12'}},
  ));
  fireEvent.click(screen.getByRole('button', {name: 'Show all payout accounts'}));
  await waitFor(() => expect(api.get).toHaveBeenLastCalledWith(
    '/api/v1/admin/financial/payout-accounts',
    {params: {page: 1}},
  ));
});
