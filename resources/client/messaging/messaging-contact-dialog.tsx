import {auth} from '@common/auth/use-auth';
import {Button, LinkButton} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Textarea} from '@shadcn/forms/textarea/textarea';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {cn} from '@ui/utils/cn';
import {MailIcon, XIcon} from 'lucide-react';
import {useState, type CSSProperties} from 'react';
import {useNavigate} from 'react-router';
import {
  createMessagingConversation,
  sendMessagingMessage,
} from './messaging-api';
import {saveMessagingDraft} from './messaging-draft';

export function MessagingContactDialog({
  storeId,
  creatorName,
  buttonClassName,
  buttonStyle,
  availableForWork,
}: {
  storeId: number;
  creatorName: string;
  buttonClassName?: string;
  buttonStyle?: CSSProperties;
  availableForWork?: boolean;
}) {
  const {trans} = useTrans();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);

  const submit = async () => {
    const message = body.trim();
    if (!message || sending) return;
    if (!auth.isLoggedIn) {
      saveMessagingDraft({storeId, body: message});
      navigate('/login');
      return;
    }

    setSending(true);
    setError(undefined);
    try {
      const conversation = await createMessagingConversation(storeId);
      await sendMessagingMessage(conversation.id, message);
      setOpen(false);
      setBody('');
      navigate(`/myportal/messages/${conversation.id}`);
    } catch {
      setError(trans({message: 'Unable to send your message. Please try again.'}));
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        render={
          <LinkButton
            to="#message-creator"
            variant="ghost"
            className={cn(
              buttonClassName,
              'w-full h-auto min-h-11 whitespace-normal [overflow-wrap:anywhere] @4xl:w-auto @4xl:min-w-40 @4xl:max-w-56',
            )}
            style={buttonStyle}
            onClick={event => {
              event.preventDefault();
              setOpen(true);
            }}
          />
        }
      >
        <MailIcon data-icon="inline-start" />
        {availableForWork ? (
          <Trans message="Contact for work" />
        ) : (
          <Trans message="Message me" />
        )}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content className="gap-4 sm:max-w-lg">
          <Dialog.CloseButton
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="absolute inset-e-3 top-3"
              />
            }
            aria-label={trans({message: 'Close dialog'})}
          >
            <XIcon aria-hidden="true" />
          </Dialog.CloseButton>
          <Dialog.Header className="pe-8">
            <Dialog.Title>
              <Trans message="Message :creator" values={{creator: creatorName}} />
            </Dialog.Title>
            <Dialog.Description>
              <Trans message="Start a private conversation with this creator." />
            </Dialog.Description>
          </Dialog.Header>
          <form
            className="flex flex-col gap-3"
            onSubmit={event => {
              event.preventDefault();
              void submit();
            }}
          >
            <Textarea
              autoFocus
              rows={5}
              maxLength={5000}
              value={body}
              onChange={event => setBody(event.target.value)}
              placeholder={trans({message: 'Write your message...'})}
              aria-label={trans({message: 'Message'})}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={!body.trim() || sending}>
              {sending ? <Spinner /> : null}
              <Trans message="Send message" />
            </Button>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
