import {BroadcastNotification} from '@common/notifications/database-notification';
import {notificationTabKey, reconcileNotifications} from '@common/notifications/notifications-queries';
import {decodeNotificationText} from '@common/notifications/safe-notification-content';
import {useAuth} from '@common/auth/use-auth';
import {bootEcho} from '@app/dashboard/websockets/boot-echo';
import {toast} from '@shadcn/toast/toast';
import {
  getBootstrapData,
} from '@ui/bootstrap-data/bootstrap-data-store';
import {useSettings} from '@ui/settings/use-settings';
import {useEffect} from 'react';

function rememberNotification(seen: Set<string>, id: string): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  if (seen.size > 512) {
    const oldest = seen.values().next().value;
    if (oldest !== undefined) seen.delete(oldest);
  }
  return true;
}

function showNotification(
  payload: BroadcastNotification,
  userId: number,
  seen: Set<string>,
) {
  const current = getBootstrapData().user;
  if (current?.id !== userId) return;
  if (payload.id && !rememberNotification(seen, payload.id)) return;

  void reconcileNotifications(userId);
  const preview = decodeNotificationText(
    payload.lines?.[0]?.content?.replace(/<[^>]+>/g, '') ?? '',
  ).trim();
  if (preview) toast(preview);
}

/**
 * Listen for Laravel database-notification broadcasts on App.User.{id}.
 * No-ops when notifications or websockets are disabled, or when the
 * broadcasting driver is log/null.
 */
export function useUserNotificationListener() {
  const {user, isLoggedIn} = useAuth();
  const {notifications, websockets, broadcasting} = useSettings();

  useEffect(() => {
    if (!isLoggedIn || !user?.id || !notifications?.integrated) return;

    const userId = user.id;
    const channelName = `App.User.${userId}`;
    const seen = new Set<string>();
    const reconcile = () => void reconcileNotifications(userId);
    const onStorage = (event: StorageEvent) => {
      if (event.key === notificationTabKey && event.newValue?.startsWith(`${userId}:`)) {
        reconcile();
      }
    };
    let cancelled = false;
    let detach: (() => void) | undefined;

    window.addEventListener('focus', reconcile);
    window.addEventListener('storage', onStorage);
    reconcile();

    if (websockets?.integrated && broadcasting?.driver && !['log', 'null'].includes(broadcasting.driver)) {
      bootEcho().then(echo => {
        if (cancelled || !echo) return;

        const channel = echo.private(channelName);
        channel.notification((payload: BroadcastNotification) => {
          if (!cancelled) showNotification(payload, userId, seen);
        });
        const connection = 'pusher' in echo.connector ? echo.connector.pusher?.connection : undefined;
        connection?.bind('connected', reconcile);
        channel.subscribed?.(reconcile);
        detach = () => {
          connection?.unbind('connected', reconcile);
          echo.leave(channelName);
        };
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('focus', reconcile);
      window.removeEventListener('storage', onStorage);
      detach?.();
    };
  }, [
    isLoggedIn,
    user?.id,
    notifications?.integrated,
    websockets?.integrated,
    broadcasting?.driver,
  ]);
}
