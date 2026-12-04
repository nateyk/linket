import {Notification} from '@app/gen/schemas/notification';
import {NotificationData} from '@app/gen/schemas/notification-data';
import {
  decodeNotificationText,
  notificationActionPath,
} from '@common/notifications/safe-notification-content';
import {FormattedRelativeTime} from '@ui/i18n/formatted-relative-time';
import {MixedImage} from '@ui/images/mixed-image';
import clsx from 'clsx';
import {JSXElementConstructor} from 'react';

type Props = {
  notification: Notification;
  line: NotificationData['lines'][number];
  index: number;
  onAction?: () => void;
  iconRenderer?: JSXElementConstructor<{icon: string}>;
};

export function NotificationLine({
  notification,
  line,
  index,
  iconRenderer,
  onAction,
}: Props) {
  const isPrimary = line.type === 'primary' || index === 0;
  const Icon = iconRenderer || DefaultIconRenderer;
  const action = notificationActionPath(line.action?.action);
  const Element = action ? 'a' : 'div';

  return (
    <>
      <Element
        key={index}
        className={clsx(
          'flex items-center gap-2',
          action && 'hover:underline',
          isPrimary
            ? 'text-foreground text-sm'
            : 'mt-1.5 text-xs text-muted-foreground',
        )}
        href={action}
        onClick={action ? onAction : undefined}
        title={action && line.action?.label}
      >
        {line.icon && <Icon icon={line.icon} />}
        <div className="min-w-0 break-words">
          {decodeNotificationText(line.content)}
        </div>
      </Element>
      {index === 0 && (
        <time className="text-xs text-muted-foreground">
          <FormattedRelativeTime date={notification.created_at} />
        </time>
      )}
    </>
  );
}

interface DefaultIconRendererProps {
  icon: string;
}
function DefaultIconRenderer({icon}: DefaultIconRendererProps) {
  return <MixedImage src={icon} />;
}
