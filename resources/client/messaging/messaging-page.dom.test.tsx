/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter} from 'react-router';
import {expect, test, vi} from 'vitest';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {Component} from './creator-messaging-page';

const {list} = vi.hoisted(() => ({list: vi.fn()}));
vi.mock('@common/auth/use-auth', () => ({
  auth: {isLoggedIn: true, user: {id: 1}},
  useAuth: () => ({isLoggedIn: true}),
}));
vi.mock('./messaging-api', () => ({
  listMessagingConversations: list,
  getMessagingConversation: vi.fn(),
  listMessagingMessages: vi.fn(),
  markMessagingConversationRead: vi.fn(),
  createMessagingConversation: vi.fn(),
  sendMessagingMessage: vi.fn(),
}));
vi.mock('@app/dashboard/websockets/echo-store', () => ({
  echoStore: vi.fn(),
}));
vi.mock('@app/digital-products/public/portal-library-layout', () => ({
  PortalLibraryLayout: () => null,
}));
vi.mock('@app/digital-products/public/my-portal-sidebar', () => ({
  PortalSidebar: () => null,
}));

test('inbox exposes the fetch error and only shows empty after a successful retry', async () => {
  list.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce({data: []});
  const queries = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(
    <MemoryRouter initialEntries={['/dashboard/messages']}>
      <QueryClientProvider client={queries}>
        <DashboardLayoutContextProvider name="messaging-test">
          {() => <Component />}
        </DashboardLayoutContextProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  const error = await screen.findByRole('alert');
  expect(error.textContent).toContain('Unable to load conversations');
  expect(screen.queryByText('No conversations yet')).toBeNull();
  await userEvent.click(screen.getByRole('button', {name: 'Retry', exact: true}));
  expect(await screen.findByText('No conversations yet')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(list).toHaveBeenCalledTimes(2);
  queries.clear();
});
