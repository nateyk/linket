/** @vitest-environment jsdom */
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {render, screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {MemoryRouter, Route, Routes} from 'react-router';
import {afterEach, expect, test, vi} from 'vitest';
import {DashboardLayoutContextProvider} from '@common/ui/dashboard/dashboard-layout-context';
import {Component} from './creator-messaging-page';

const {list, thread, messages} = vi.hoisted(() => ({list: vi.fn(), thread: vi.fn(), messages: vi.fn()}));
vi.mock('@common/auth/use-auth', () => ({
  auth: {isLoggedIn: true, user: {id: 1}},
  useAuth: () => ({isLoggedIn: true}),
}));
vi.mock('./messaging-api', () => ({
  listMessagingConversations: list,
  getMessagingConversation: thread,
  listMessagingMessages: messages,
  markMessagingConversationRead: vi.fn(() => Promise.resolve()),
  createMessagingConversation: vi.fn(),
  sendMessagingMessage: vi.fn(),
}));
vi.mock('@app/dashboard/websockets/echo-store', () => ({
  echoStore: () => ({listen: () => () => {}}),
}));
vi.mock('@app/digital-products/public/portal-library-layout', () => ({
  PortalLibraryLayout: () => null,
}));
vi.mock('@app/digital-products/public/my-portal-sidebar', () => ({
  PortalSidebar: () => null,
}));

afterEach(() => { list.mockReset(); thread.mockReset(); messages.mockReset(); });

function renderMessaging(path = '/dashboard/messages') {
  const queries = new QueryClient({defaultOptions: {queries: {retry: false}}});
  render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queries}>
        <DashboardLayoutContextProvider name="messaging-test">
          {() => <Routes><Route path='/dashboard/messages/:conversationId?' element={<Component />} /></Routes>}
        </DashboardLayoutContextProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return queries;
}

test('inbox exposes the fetch error and only shows empty after a successful retry', async () => {
  list.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce({data: []});
  const queries = renderMessaging();
  const error = await screen.findByRole('alert');
  expect(error.textContent).toContain('Unable to load conversations');
  expect(screen.queryByText('No conversations yet')).toBeNull();
  await userEvent.click(screen.getByRole('button', {name: 'Retry', exact: true}));
  expect(await screen.findByText('No conversations yet')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(list).toHaveBeenCalledTimes(2);
  queries.clear();
});

const exampleConversation = {
  id: 17,
  store: {id: 1, name: 'Synthetic storefront'},
  customer: {id: 2, name: 'Synthetic buyer'},
  creator: {id: 1, name: 'Synthetic creator'},
  unread_count: 0,
  created_at: '2026-12-29T00:00:00Z',
};

test('thread fetch errors do not masquerade as a new empty conversation', async () => {
  list.mockResolvedValue({data: [exampleConversation]});
  thread.mockResolvedValue(exampleConversation);
  messages.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce({data: []});
  const queries = renderMessaging('/dashboard/messages/17');
  expect((await screen.findByRole('alert')).textContent).toContain('Unable to load messages');
  expect(screen.queryByText('Start the conversation')).toBeNull();
  await userEvent.click(screen.getByRole('button', {name: 'Retry', exact: true}));
  expect(await screen.findByText('Start the conversation')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(messages).toHaveBeenCalledTimes(2);
  queries.clear();
});

test('direct thread links show failed conversation metadata rather than a select prompt', async () => {
  list.mockResolvedValue({data: []});
  thread.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce(exampleConversation);
  messages.mockResolvedValue({data: []});
  const queries = renderMessaging('/dashboard/messages/17');
  expect((await screen.findByRole('alert')).textContent).toContain('Unable to load conversation');
  expect(screen.queryByText('Select a conversation')).toBeNull();
  await userEvent.click(screen.getByRole('button', {name: 'Retry', exact: true}));
  expect(await screen.findByText('Start the conversation')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(thread).toHaveBeenCalledTimes(2);
  queries.clear();
});
