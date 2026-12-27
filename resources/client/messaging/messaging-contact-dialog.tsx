import {auth} from '@common/auth/use-auth';
import {LinkButton} from '@shadcn/button/button';
import {Trans} from '@ui/i18n/trans';
import {cn} from '@ui/utils/cn';
import {MessageCircleIcon} from 'lucide-react';
import type {CSSProperties} from 'react';
import {saveMessagingDraft} from './messaging-draft';

export function MessagingContactAction({
  storeId,
  creatorName,
  buttonClassName,
  buttonStyle,
  availableForWork,
}: {
  storeId: number;
  creatorName?: string;
  buttonClassName?: string;
  buttonStyle?: CSSProperties;
  availableForWork?: boolean;
}) {
  const destination = getMessagingDestination();

  return (
    <LinkButton
      to={destination}
      variant="ghost"
      className={cn(
        buttonClassName,
        'w-full h-auto min-h-11 whitespace-normal [overflow-wrap:anywhere] @4xl:w-auto @4xl:min-w-40 @4xl:max-w-56',
      )}
      style={buttonStyle}
      onClick={() => {
        saveMessagingDraft({storeId, body: '', creatorName});
      }}
    >
      <MessageCircleIcon data-icon="inline-start" />
      {availableForWork ? (
        <Trans message="Contact for work" />
      ) : (
        <Trans message="Message me" />
      )}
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
