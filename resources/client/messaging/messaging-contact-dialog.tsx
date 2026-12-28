import {auth} from '@common/auth/use-auth';
import {LinkButton} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {MessagesSquareIcon} from 'lucide-react';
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
      variant="ghost"
      size={iconOnly ? 'icon-sm' : 'default'}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      className={cn(
        buttonClassName,
        iconOnly
          ? 'size-10 shrink-0 p-0'
          : 'h-auto min-h-11 w-full whitespace-normal [overflow-wrap:anywhere] @4xl:w-auto @4xl:min-w-40 @4xl:max-w-56',
      )}
      style={buttonStyle}
      onClick={() => {
        saveMessagingDraft({storeId, body: '', creatorName});
      }}
    >
      <MessagesSquareIcon className="size-4 shrink-0" aria-hidden="true" />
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
