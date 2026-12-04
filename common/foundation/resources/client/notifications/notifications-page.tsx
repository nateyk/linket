import {useUserNotificationListener} from '@app/dashboard/websockets/use-user-notification-listener';
import {
  listNotificationsOptions,
  markNotificationsAsReadOptions,
} from '@common/notifications/notifications-queries';
import {Footer} from '@common/ui/footer/footer';
import {Button, LinkButton} from '@shadcn/button/button';
import {useMutation, useQuery} from '@tanstack/react-query';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {CheckCheckIcon, SettingsIcon} from 'lucide-react';
import {Fragment, useState} from 'react';
import {useAuth} from '../auth/use-auth';
import {StaticPageTitle} from '../seo/static-page-title';
import {DashboardLayout} from '../ui/dashboard/dashboard-layout';
import {Navbar} from '../ui/navigation/navbar/navbar';
import {NotificationEmptyState} from './notification-empty-state';
import {NotificationList} from './notification-list';

export function Component() {
  useUserNotificationListener();
  const {user} = useAuth();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [cursor, setCursor] = useState('start');
  const query = useQuery(listNotificationsOptions({perPage: 30, filter, cursor}));
  const notifications = query.data?.data || [];
  const hasUnread = !!user?.unread_notifications_count;
  const markAsRead = useMutation(markNotificationsAsReadOptions());
  const {notif} = useSettings();

  const handleMarkAsRead = () => {
    if (!hasUnread) return;
    markAsRead.mutate({
      markAllAsUnread: true,
    });
  };

  const markAsReadButton = (
    <Button
      variant="outline"
      color="primary"
      size="sm"
      onClick={handleMarkAsRead}
      disabled={markAsRead.isPending}
      className="ml-auto"
    >
      <CheckCheckIcon />
      <Trans message="Mark all as read" />
    </Button>
  );

  return (
    <Fragment>
      <StaticPageTitle>
        <Trans message="Notifications" />
      </StaticPageTitle>

      <Navbar.Root size="sm" className="sticky top-0 z-10 border-b bg-background">
        <Navbar.Logo />
        <Navbar.Menu position="notifications-page" />
        <Navbar.Content className="ml-auto">
          <Navbar.AuthContent />
        </Navbar.Content>
      </Navbar.Root>

      <div className="mx-auto min-h-250 max-w-6xl p-4 md:p-6">
        <div className="mb-7.5 flex items-center gap-6">
          <DashboardLayout.SectionTitle render={<h1 />}>
            <Trans message="Notifications" />
          </DashboardLayout.SectionTitle>
          {hasUnread && markAsReadButton}
          {notif.subs.integrated && (
            <LinkButton
              size="icon"
              className="ml-auto text-muted-foreground"
              to="/notifications/settings"
              target="_blank"
            >
              <SettingsIcon />
            </LinkButton>
          )}
        </div>
        <div className="mb-4 flex gap-2" role="group" aria-label="Filter notifications">
          {(['all', 'unread'] as const).map(value => (
            <Button
              key={value}
              size="sm"
              variant={filter === value ? 'default' : 'outline'}
              aria-pressed={filter === value}
              onClick={() => {
                setFilter(value);
                setCursor('start');
              }}
            >
              {value === 'all' ? <Trans message="All" /> : <Trans message="Unread" />}
            </Button>
          ))}
        </div>
        {query.isPending ? (
          <p role="status"><Trans message="Loading notifications…" /></p>
        ) : query.isError ? (
          <div role="alert" className="flex items-center gap-3">
            <p><Trans message="Couldn't load notifications." /></p>
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              <Trans message="Retry" />
            </Button>
          </div>
        ) : notifications.length ? (
          <NotificationList
            className="overflow-hidden rounded-card border"
            notifications={notifications}
          />
        ) : (
          <NotificationEmptyState />
        )}
        {(query.data?.links.prev || query.data?.links.next) && (
          <nav className="mt-4 flex gap-2" aria-label="Notification pages">
            <Button
              size="sm"
              variant="outline"
              disabled={!query.data.links.prev}
              onClick={() => setCursor(readCursor(query.data.links.prev))}
            >
              <Trans message="Previous" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!query.data.links.next}
              onClick={() => setCursor(readCursor(query.data.links.next))}
            >
              <Trans message="Next" />
            </Button>
          </nav>
        )}
      </div>
      <Footer className="mx-auto mt-12 max-w-6xl p-4 md:p-6" />
    </Fragment>
  );
}

function readCursor(link?: string | null): string {
  return link ? new URL(link, window.location.origin).searchParams.get('cursor') ?? 'start' : 'start';
}
