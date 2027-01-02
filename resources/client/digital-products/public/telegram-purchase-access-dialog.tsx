import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {Button} from '@shadcn/button/button';
import {Dialog} from '@shadcn/dialog/dialog';
import {Trans} from '@ui/i18n/trans';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {ExternalLinkIcon, RefreshCwIcon, SendIcon} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';
import {TelegramIdentityPanel} from '@app/dashboard/telegram-access/telegram-identity-panel';

type Access = {active: boolean; status: string; duration_days: number; starts_at: string | null; expires_at: string | null};

function validPrivateInvite(value: unknown): value is string {
  return typeof value === 'string' && /^https:\/\/t\.me\/(?:\+|joinchat\/)[A-Za-z0-9_-]{8,128}$/.test(value);
}

export function TelegramPurchaseAccessDialog({orderId, title, onClose}: {orderId: string; title: string; onClose: () => void}) {
  const [access, setAccess] = useState<Access>();
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [joinUrl, setJoinUrl] = useState<string>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadFailed(false);
    setJoinUrl(undefined);
    apiClient.get(`/api/v1/telegram-access/purchases/${orderId}`, {signal: controller.signal}).then(({data}) => {
      if (controller.signal.aborted) return;
      if (typeof data?.active !== 'boolean' || typeof data.status !== 'string' || !Number.isInteger(data.duration_days)) throw new Error('Invalid Telegram purchase status.');
      setAccess(data);
    }).catch(() => { if (!controller.signal.aborted) setLoadFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [orderId, retry]);

  const issue = async () => {
    if (running.current || !access?.active) return;
    running.current = true;
    setBusy(true);
    setError('');
    setJoinUrl(undefined);
    try {
      const {data} = await apiClient.post(`/api/v1/telegram-access/purchases/${orderId}/join`);
      if (typeof data?.status !== 'string') throw new Error('Invalid Telegram membership status.');
      if (validPrivateInvite(data.join_url)) setJoinUrl(data.join_url);
      else if (data.join_url !== null) throw new Error('Invalid private join link.');
      setAccess(previous => previous ? {...previous, status: data.status} : previous);
    } catch (reason) {
      setError(getApiErrorMessage(reason) || 'Could not verify Telegram access. Try again later.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open onOpenChange={open => {if (!open) onClose();}}>
      <Dialog.Portal><Dialog.Backdrop /><Dialog.Content className="sm:max-w-lg">
        <Dialog.Header><Dialog.Title><Trans message="Telegram access" /></Dialog.Title><Dialog.Description>{title}</Dialog.Description></Dialog.Header>
        <Dialog.Body className="flex min-w-0 flex-col gap-4">
          {loading ? <p role="status"><Trans message="Checking purchase access..." /></p> : loadFailed || !access ? (
            <div role="alert" className="space-y-2"><p><Trans message="Unable to load access for this purchase." /></p><Button variant="outline" onClick={() => setRetry(v => v + 1)}><Trans message="Retry" /></Button></div>
          ) : <>
            <div className="rounded-card border border-border p-3 flex flex-col gap-1 text-sm">
              <p className="font-medium">{access.active ? <Trans message="Active purchase" /> : <Trans message="Access not active" />}</p>
              {access.expires_at ? <p><Trans message="Expires:" /> <FormattedDate date={access.expires_at} /></p> : access.active && <p><Trans message="No fixed expiry" /></p>}
            </div>
            {!access.active ? <p className="text-sm text-muted-foreground"><Trans message="This purchase cannot currently grant private Telegram membership." /></p> :
              access.status === 'connect_required' ? <TelegramIdentityPanel onConnected={() => setRetry(v => v + 1)} /> : <>
                {access.status === 'joined' && <p role="status" className="text-sm"><Trans message="Membership was previously confirmed. Check again if you have left the chat." /></p>}
                {access.status === 'needs_review' && <p role="status" className="text-sm"><Trans message="Membership needs confirmation. If the state persists, contact Linket support." /></p>}
                {access.status === 'join_pending' && <p className="text-sm text-muted-foreground"><Trans message="Open your private invitation and request to join using your connected Telegram account." /></p>}
                {joinUrl ? <Button className="w-fit min-h-11" render={<a href={joinUrl} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" />}><ExternalLinkIcon data-icon="inline-start" aria-hidden="true" /><Trans message="Open private invitation" /></Button> :
                  <Button className="w-fit min-h-11" variant="outline" disabled={busy} onClick={() => void issue()}><SendIcon data-icon="inline-start" aria-hidden="true" /><Trans message={access.status === 'joined' ? 'Check membership' : 'Get private invitation'} /></Button>}
                <Button className="w-fit min-h-11" variant="ghost" disabled={busy} onClick={() => setRetry(v => v + 1)}><RefreshCwIcon data-icon="inline-start" aria-hidden="true" /><Trans message="Refresh access status" /></Button>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              </>}
          </>}
        </Dialog.Body>
        <Dialog.Footer><Dialog.CloseButton render={<Button variant="outline" className="min-h-11" />}><Trans message="Close" /></Dialog.CloseButton></Dialog.Footer>
      </Dialog.Content></Dialog.Portal>
    </Dialog.Root>
  );
}
