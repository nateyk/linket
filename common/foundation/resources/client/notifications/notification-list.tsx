import {Notification} from '@app/gen/schemas/notification';
import {NotificationData} from '@app/gen/schemas/notification-data';
import {SiteConfigContext} from '@common/core/settings/site-config-context';
import {NotificationLine} from '@common/notifications/notification-line';
import {markNotificationsAsReadOptions} from '@common/notifications/notifications-queries';
import {notificationActionPath} from '@common/notifications/safe-notification-content';
import {Button, LinkButton} from '@shadcn/button/button';
import {useMutation} from '@tanstack/react-query';
import {Trans} from '@ui/i18n/trans';
import {MixedImage} from '@ui/images/mixed-image';
import clsx from 'clsx';
import {DownloadIcon, UserRoundPlus, UsersRound} from 'lucide-react';
import React, {ComponentProps, JSXElementConstructor, use} from 'react';

const iconMap = {
  'group-add': UserRoundPlus,
  people: UsersRound,
  'export-csv': DownloadIcon,
} as Record<string, JSXElementConstructor<ComponentProps<'svg'>>>;

interface NotificationListProps {
  notifications: Notification[];
  className?: string;
}
export function NotificationList({
  notifications,
  className,
}: NotificationListProps) {
  const {notifications: config} = use(SiteConfigContext);

  return (
    <div className={className}>
      {notifications.map((notification, index) => {
        const isLast = notifications.length - 1 === index;
        const Renderer =
          config?.renderMap?.[notification.type] || NotificationListItem;
        return (
          <Renderer
            key={notification.id}
            notification={notification}
            isLast={isLast}
          />
        );
      })}
    </div>
  );
}

export interface NotificationListItemProps {
  notification: Notification;
  onActionButtonClick?: ButtonActionsProps['onActionClick'];
  lineIconRenderer?: JSXElementConstructor<{icon: string}>;
  isLast: boolean;
}
export function NotificationListItem({
  notification,
  onActionButtonClick,
  lineIconRenderer,
  isLast,
}: NotificationListItemProps) {
  const markAsRead = useMutation(markNotificationsAsReadOptions());
  const mainAction = notification.data.mainAction;
  const actionPath = notificationActionPath(mainAction?.action);

  const unread = !notification.read_at;
  const markRead = () => {
    if (unread && !markAsRead.isPending) markAsRead.mutate({ids: [notification.id]});
  };

  return (
    <article
      className={clsx(
        'relative flex items-start gap-3 bg-muted px-4 py-4 sm:px-6',
        !isLast && 'border-b',
        unread && 'bg-background',
      )}
    >
      <span className="mt-1.5 size-2 shrink-0">
        {unread && (
          <>
            <span aria-hidden className="block size-2 rounded-full bg-primary" />
            <span className="sr-only"><Trans message="Unread" /></span>
          </>
        )}
      </span>
      {notification.data.image && (
        <MixedImage
          className="size-5 shrink-0 text-muted-foreground"
          src={iconMap[notification.data.image] || notification.data.image}
        />
      )}
      <div className="min-w-0">
        {notification.data.lines.map((line, index) => (
          <NotificationLine
            iconRenderer={lineIconRenderer}
            notification={notification}
            line={line}
            index={index}
            onAction={markRead}
            key={index}
          />
        ))}
        {actionPath?.startsWith('/csv/download/') ? (
          <Button size="xs" variant="outline" className="mt-2" render={<a href={actionPath} />} onClick={markRead}>
            {mainAction?.label || <Trans message="Open notification" />}
          </Button>
        ) : actionPath && (
          <LinkButton size="xs" variant="outline" className="mt-2" to={actionPath} onClick={markRead}>
            {mainAction?.label || <Trans message="Open notification" />}
          </LinkButton>
        )}
        {unread && !actionPath && (
          <Button size="xs" variant="ghost" className="mt-2" disabled={markAsRead.isPending} onClick={markRead}>
            <Trans message="Mark as read" />
          </Button>
        )}
        <ButtonActions
          onActionClick={onActionButtonClick}
          onOpen={markRead}
          notification={notification}
        />
      </div>
    </article>
  );
}

interface ButtonActionsProps {
  onOpen?: () => void;
  notification: Notification;
  onActionClick?: (
    e: React.MouseEvent,
    action: NonNullable<NotificationData['buttonActions']>[number],
  ) => void;
}
function ButtonActions({notification, onActionClick, onOpen}: ButtonActionsProps) {
  if (!notification.data.buttonActions) return null;

  // if there's no action handler provided, assume action is internal url and render a link
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      {notification.data.buttonActions.map((action, index) => {
        const variant = index === 0 ? 'default' : 'outline';
        const color = index === 0 ? 'primary' : undefined;

        if (!onActionClick) {
          const actionPath = notificationActionPath(action.action);
          if (!actionPath) return null;

          return (
            <LinkButton
              key={index}
              size="xs"
              variant={variant}
              color={color}
              to={actionPath}
              onClick={onOpen}
            >
              {action.label}
            </LinkButton>
          );
        }

        return (
          <Button
            key={index}
            size="xs"
            variant={variant}
            color={color}
            onClick={e => {
              onOpen?.();
              onActionClick(e, action);
            }}
          >
            {action.label}
          </Button>
        );
      })}
    </div>
  );
}
