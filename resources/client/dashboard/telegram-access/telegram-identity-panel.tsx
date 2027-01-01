import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {Button} from '@shadcn/button/button';
import {Input} from '@shadcn/forms/input/input';
import {Trans} from '@ui/i18n/trans';
import {CheckCircleIcon, ExternalLinkIcon} from 'lucide-react';
import {useEffect, useRef, useState} from 'react';

type Challenge = {challenge_id: string; connect_url: string; expires_at: string};

function safeBotLink(value: string) {
  try {
    const url = new URL(value);
    return url.origin === 'https://t.me' && !url.username && !url.password && !url.hash &&
      [...url.searchParams.keys()].length === 1 &&
      /^\/[A-Za-z][A-Za-z0-9_]{4,31}$/.test(url.pathname) &&
      /^ta_[A-Za-z0-9]{48}$/.test(url.searchParams.get('start') ?? '');
  } catch {
    return false;
  }
}

export function TelegramIdentityPanel({onConnected}: {onConnected: () => void}) {
  const [state, setState] = useState<'loading' | 'connected' | 'unconnected' | 'error'>('loading');
  const [challenge, setChallenge] = useState<Challenge>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const inFlight = useRef(false);
  const connectedRef = useRef(onConnected);
  connectedRef.current = onConnected;

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    apiClient.get('/api/v1/telegram-access/identity', {signal: controller.signal}).then(({data}) => {
      if (controller.signal.aborted) return;
      if (typeof data?.connected !== 'boolean') throw new Error('Invalid Telegram connection status.');
      setState(data.connected ? 'connected' : 'unconnected');
      if (data.connected) connectedRef.current();
    }).catch(() => { if (!controller.signal.aborted) setState('error'); });
    return () => controller.abort();
  }, [retry]);

  const run = async (confirm: boolean) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      if (confirm && challenge) {
        const {data} = await apiClient.post('/api/v1/telegram-access/identity/confirm', {challenge_id: challenge.challenge_id, code});
        if (data?.connected !== true) throw new Error('Telegram connection was not confirmed.');
        setChallenge(undefined);
        setCode('');
        setState('connected');
        connectedRef.current();
      } else {
        const {data} = await apiClient.post('/api/v1/telegram-access/identity/start');
        if (!safeBotLink(data.connect_url)) throw new Error('Invalid Telegram connection link.');
        setChallenge(data);
        setCode('');
      }
    } catch (reason) {
      setError(getApiErrorMessage(reason) || 'Could not connect to Telegram. Try again.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  if (state === 'loading') return <p role="status" className="text-sm text-muted-foreground"><Trans message="Checking Telegram connection..." /></p>;
  if (state === 'error') return <div className="space-y-2"><p role="alert"><Trans message="Could not load Telegram connection." /></p><Button type="button" variant="outline" onClick={() => setRetry(v => v + 1)}><Trans message="Retry" /></Button></div>;
  if (state === 'connected') return <p role="status" className="flex items-center gap-2 text-sm"><CheckCircleIcon className="size-4 text-primary" aria-hidden="true" /><Trans message="Telegram account connected" /></p>;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-sm text-muted-foreground"><Trans message="Connect your Telegram account once. Linket uses your verified identity to manage your private access." /></p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!challenge ? (
        <Button type="button" variant="outline" className="w-fit min-h-11" disabled={busy} onClick={() => void run(false)}><Trans message="Connect Telegram" /></Button>
      ) : (
        <>
          <Button type="button" className="w-fit min-h-11" render={<a href={challenge.connect_url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" />}>
            <ExternalLinkIcon data-icon="inline-start" aria-hidden="true" /><Trans message="Open Telegram and start bot" />
          </Button>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="telegram-confirmation-code" className="text-sm font-medium"><Trans message="6-digit confirmation code" /></label>
            <Input id="telegram-confirmation-code" value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6} onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
            <p className="text-xs text-muted-foreground"><Trans message="Enter the code sent by the Linket Access bot. It expires in 10 minutes." /></p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" className="min-h-11" disabled={busy || !/^\d{6}$/.test(code)} onClick={() => void run(true)}><Trans message="Confirm account" /></Button>
            <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void run(false)}><Trans message="New code" /></Button>
          </div>
        </>
      )}
    </div>
  );
}
