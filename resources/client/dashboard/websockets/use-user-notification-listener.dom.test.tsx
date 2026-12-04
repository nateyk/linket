/**
 * @vitest-environment jsdom
 */
import {render} from '@testing-library/react';
import {afterEach, beforeEach, expect, test, vi} from 'vitest';

const {
  leave,
  reconcileNotifications,
  connected,
  toast,
  getBootstrapData,
  echo,
  handlers,
} = vi.hoisted(() => {
  const leaveFn = vi.fn();
  const connected: Array<() => void> = [];
  const handlersList: Array<(payload: unknown) => void> = [];
  const privateChannelObj = {
    notification: (handler: (payload: unknown) => void) => {
      handlersList.push(handler);
      return privateChannelObj;
    },
  };
  const echoObj = {
    private: vi.fn(() => privateChannelObj),
    leave: leaveFn,
    connector: {pusher: {connection: {
      bind: (_event: string, callback: () => void) => connected.push(callback),
      unbind: vi.fn(),
    }}},
  };

  return {
    leave: leaveFn,
    reconcileNotifications: vi.fn(),
    connected,
    toast: vi.fn(),
    getBootstrapData: vi.fn(),
    echo: echoObj,
    handlers: handlersList,
  };
});

vi.mock('@common/auth/use-auth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('@ui/settings/use-settings', () => ({
  useSettings: vi.fn(),
}));

vi.mock('@app/dashboard/websockets/boot-echo', () => ({
  bootEcho: vi.fn(async () => echo),
}));

vi.mock('@common/notifications/notifications-queries', () => ({
  reconcileNotifications,
  notificationTabKey: 'linket.notifications.changed',
}));

vi.mock('@shadcn/toast/toast', () => ({
  toast: (...args: unknown[]) => toast(...args),
}));

vi.mock('@ui/bootstrap-data/bootstrap-data-store', () => ({
  getBootstrapData: () => getBootstrapData(),
}));

import {useAuth} from '@common/auth/use-auth';
import {useSettings} from '@ui/settings/use-settings';
import {bootEcho} from '@app/dashboard/websockets/boot-echo';
import {useUserNotificationListener} from './use-user-notification-listener';

function Harness() {
  useUserNotificationListener();
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  handlers.length = 0;
  connected.length = 0;
  getBootstrapData.mockReturnValue({
    user: {id: 7, unread_notifications_count: 2},
  });
});

afterEach(() => {
  vi.clearAllMocks();
  handlers.length = 0;
  connected.length = 0;
});

test('does not boot Echo when notifications or websockets are disabled', () => {
  vi.mocked(useAuth).mockReturnValue({
    isLoggedIn: true,
    user: {id: 7},
  } as any);
  vi.mocked(useSettings).mockReturnValue({
    notifications: {integrated: false},
    websockets: {integrated: true},
    broadcasting: {driver: 'reverb'},
  } as any);

  render(<Harness />);

  expect(bootEcho).not.toHaveBeenCalled();
});

test('subscribes to App.User.{id}, reconciles the count on events and reconnect and only toasts once', async () => {
  vi.mocked(useAuth).mockReturnValue({
    isLoggedIn: true,
    user: {id: 7},
  } as any);
  vi.mocked(useSettings).mockReturnValue({
    notifications: {integrated: true},
    websockets: {integrated: true},
    broadcasting: {driver: 'reverb'},
  } as any);

  const {unmount} = render(<Harness />);

  await vi.waitFor(() => {
    expect(echo.private).toHaveBeenCalledWith('App.User.7');
  });

  await vi.waitFor(() => {
    expect(handlers.length).toBeGreaterThan(0);
  });
  const payload = {
    id: 'review-event-id',
    lines: [{content: '<b>Payout approved</b> for the creator&#039;s account'}],
  };
  handlers.at(-1)!(payload);
  handlers.at(-1)!(payload);

  expect(reconcileNotifications).toHaveBeenCalledWith(7);
  expect(reconcileNotifications).toHaveBeenCalledTimes(2);
  expect(toast).toHaveBeenCalledExactlyOnceWith("Payout approved for the creator's account");

  connected[0]();
  expect(reconcileNotifications).toHaveBeenCalledTimes(3);
  window.dispatchEvent(new StorageEvent('storage', {
    key: 'linket.notifications.changed',
    newValue: '7:from-other-tab',
  }));
  expect(reconcileNotifications).toHaveBeenCalledTimes(4);

  getBootstrapData.mockReturnValue({user: {id: 8}});
  handlers[0]({id: 'stale', lines: [{content: 'Stale'}]});
  expect(toast).toHaveBeenCalledTimes(1);

  unmount();
  await vi.waitFor(() => {
    expect(leave).toHaveBeenCalledWith('App.User.7');
  });
});
