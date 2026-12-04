import {
  listNotificationSubscriptions,
  markNotificationsAsRead,
  updateNotificationSubscriptions,
} from '@app/gen/notifications';
import type {ListNotifications200} from '@app/gen/schemas/list-notifications200';
import {ListNotificationsParams} from '@app/gen/schemas/list-notifications-params';
import {showHttpErrorToast} from '@common/http/errors/show-http-error-toast';
import {apiClient, queryClient} from '@common/http/query-client';
import {mutationOptions, queryOptions} from '@tanstack/react-query';
import {
  getBootstrapData,
  mergeBootstrapData,
} from '@ui/bootstrap-data/bootstrap-data-store';
import {FirstParam} from '@ui/utils/ts/extract-params';

export const notificationsBaseKey = ['notifications'];

type InboxParams = ListNotificationsParams & {
  filter?: 'all' | 'unread';
  cursor?: string;
};

export const notificationTabKey = 'linket.notifications.changed';

export const listNotificationsOptions = (params?: InboxParams) => {
  const userId = getBootstrapData().user?.id;
  return queryOptions({
    queryKey: [...notificationsBaseKey, userId, params],
    queryFn: async ({signal}) => {
      const response = await apiClient.get<ListNotifications200>('/api/v1/notifications', {
        params,
        signal,
      });
      return response.data;
    },
  });
};

function applyUnreadCount(userId: number, count: number) {
  const user = getBootstrapData().user;
  if (user?.id === userId && user.unread_notifications_count !== count) {
    mergeBootstrapData({user: {...user, unread_notifications_count: count}});
  }
}

export async function reconcileNotifications(userId: number) {
  if (getBootstrapData().user?.id !== userId) return;

  void queryClient.invalidateQueries({queryKey: [...notificationsBaseKey, userId]});
  const queryKey = ['notification-unread-count', userId];
  await queryClient.cancelQueries({queryKey});
  try {
    const {unreadCount} = await queryClient.fetchQuery({
      queryKey,
      queryFn: async ({signal}) => {
        const response = await apiClient.get<{unreadCount: number}>('/api/v1/notifications/unread-count', {signal});
        return response.data;
      },
    });
    applyUnreadCount(userId, unreadCount);
  } catch {
    // The next focus, reconnect or message will retry the count.
  }
}

export const markNotificationsAsReadOptions = () => {
  return mutationOptions({
    mutationFn: async (payload: FirstParam<typeof markNotificationsAsRead>) => {
      const userId = getBootstrapData().user?.id;
      const response = await markNotificationsAsRead(payload);
      return {userId, unreadCount: response.unreadCount};
    },
    onSuccess: ({userId, unreadCount}) => {
      if (!userId || getBootstrapData().user?.id !== userId) return;

      applyUnreadCount(userId, unreadCount);
      void reconcileNotifications(userId);
      try {
        localStorage.setItem(notificationTabKey, `${userId}:${crypto.randomUUID()}`);
      } catch {
        // Browsers may disable storage. Focus reconciliation still applies.
      }
    },
    onError: err => showHttpErrorToast(err),
  });
};

export const listNotificationSubscriptionsOptions = () => {
  return queryOptions({
    queryKey: ['notification-subscriptions'],
    queryFn: () => listNotificationSubscriptions(),
    staleTime: Infinity,
  });
};

export const updateNotificationSubscriptionsOptions = () => {
  return mutationOptions({
    mutationFn: (payload: FirstParam<typeof updateNotificationSubscriptions>) =>
      updateNotificationSubscriptions(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({queryKey: ['notification-subscriptions']});
    },
    onError: err => showHttpErrorToast(err),
  });
};
