/** @vitest-environment jsdom */
import {MutationObserver} from '@tanstack/react-query';
import {beforeEach, expect, it, vi} from 'vitest';

const {get, markAsRead, getBootstrapData, mergeBootstrapData} = vi.hoisted(() => ({
  get: vi.fn(),
  markAsRead: vi.fn(),
  getBootstrapData: vi.fn(),
  mergeBootstrapData: vi.fn(),
}));

vi.mock('@app/gen/notifications', () => ({
  markNotificationsAsRead: markAsRead,
}));

vi.mock('@common/http/query-client', async () => {
  const {QueryClient} = await import('@tanstack/react-query');
  return {
    apiClient: {get},
    queryClient: new QueryClient({defaultOptions: {queries: {retry: false}}}),
  };
});

vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData,
  mergeBootstrapData,
}));

import {queryClient} from '@common/http/query-client';
import {
  listNotificationsOptions,
  markNotificationsAsReadOptions,
  notificationTabKey,
  reconcileNotifications,
} from './notifications-queries';

beforeEach(() => {
  vi.resetAllMocks();
  queryClient.clear();
  localStorage.clear();
  getBootstrapData.mockReturnValue({user: {id: 7, unread_notifications_count: 6}});
});

it('loads an unread page under the current account and cursor key', async () => {
  const params = {filter: 'unread', perPage: 30, cursor: 'next'} as const;
  const page = {data: [{id: 'notification-1'}], links: {next: null}};
  get.mockResolvedValue({data: page});

  await expect(queryClient.fetchQuery(listNotificationsOptions(params))).resolves.toEqual(page);
  expect(get).toHaveBeenCalledWith('/api/v1/notifications', {params, signal: expect.any(AbortSignal)});
  expect(queryClient.getQueryData(['notifications', 7, params])).toEqual(page);

  getBootstrapData.mockReturnValue({user: {id: 8}});
  expect(listNotificationsOptions(params).queryKey).toEqual(['notifications', 8, params]);
});

it('applies the authoritative count and ignores late responses from a previous account', async () => {
  get.mockResolvedValueOnce({data: {unreadCount: 4}});
  await reconcileNotifications(7);
  expect(mergeBootstrapData).toHaveBeenCalledExactlyOnceWith({user: {id: 7, unread_notifications_count: 4}});

  get.mockImplementationOnce(async () => {
    getBootstrapData.mockReturnValue({user: {id: 8, unread_notifications_count: 2}});
    return {data: {unreadCount: 11}};
  });
  await reconcileNotifications(7);
  await reconcileNotifications(7);

  expect(get).toHaveBeenCalledTimes(2);
  expect(mergeBootstrapData).toHaveBeenCalledTimes(1);
});

it('updates a positive remaining count and signals other tabs after marking a selection read', async () => {
  markAsRead.mockResolvedValue({unreadCount: 3});
  get.mockRejectedValue(new Error('network disconnected'));

  const mutation = new MutationObserver(queryClient, markNotificationsAsReadOptions());
  await mutation.mutate({ids: ['notification-1']});
  expect(markAsRead).toHaveBeenCalledExactlyOnceWith({ids: ['notification-1']});
  expect(mergeBootstrapData).toHaveBeenCalledExactlyOnceWith({user: {id: 7, unread_notifications_count: 3}});
  expect(localStorage.getItem(notificationTabKey)).toMatch(/^7:/);
});
