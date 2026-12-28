import {auth} from '@common/auth/use-auth';
import {LinkButton} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {MessagesSquareIcon} from '@ui/icons/lucide/messages-square-icon';
import {cn} from '@ui/utils/cn';
import type {CSSProperties} from 'react';
import {saveMessagingDraft} from './messaging-draft';

export function MessagingContactAction({
  storeId,
  creatorName,
  buttonClassName,
  buttonStyle,
  availableForWork,
  iconOnly,
}: {
  storeId: number;
  creatorName?: string;
  buttonClassName?: string;
  buttonStyle?: CSSProperties;
  availableForWork?: boolean;
  iconOnly?: boolean;
}) {
  const destination = getMessagingDestination();
  const label = availableForWork ? 'Contact for work' : 'Message me';

  return (
    <LinkButton
      to={destination}
      variant={iconOnly ? 'outline' : 'ghost'}
      size={iconOnly ? 'icon-sm' : 'default'}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      className={cn(
        buttonClassName,
        iconOnly
          ? 'min-h-9 min-w-9'
          : 'h-auto min-h-11 w-full whitespace-normal [overflow-wrap:anywhere] @4xl:w-auto @4xl:min-w-40 @4xl:max-w-56',
      )}
      style={buttonStyle}
      onClick={() => {
        saveMessagingDraft({storeId, body: '', creatorName});
      }}
    >
      <MessagesSquareIcon data-icon="inline-start" />
      {iconOnly ? null : <Trans message={label} />}
    </LinkButton>
  );
}

function getMessagingDestination() {
  try {
    return auth.isLoggedIn ? '/myportal/messages' : '/login';
  } catch {
    // Public cards can render before bootstrap data is available. Treat that
    // short window as a guest visit; the login route is the safe destination.
    return '/login';
  }
}
