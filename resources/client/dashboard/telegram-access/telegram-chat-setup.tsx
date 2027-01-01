import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {Button} from '@shadcn/button/button';
import {Input} from '@shadcn/forms/input/input';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {Trans} from '@ui/i18n/trans';
import {useCallback, useEffect, useRef, useState} from 'react';
import {TelegramIdentityPanel} from './telegram-identity-panel';

type Chat = {id: number; chat_type: string; verified_at: string | null; disconnected_at: string | null; display_name?: string | null};

export function TelegramChatSetup({selected, onSelect, locked}: {selected: number | null; onSelect: (id: number) => void; locked: boolean}) {
  const [connected, setConnected] = useState(false);
  const [chats, setChats] = useState<Chat[]>([]);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [chatId, setChatId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const onConnected = useCallback(() => setConnected(true), []);
  const username = getBootstrapData()?.telegram_access_bot_username;

  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setLoading(true);
    setLoadError(false);
    apiClient.get('/api/v1/telegram-access/chats', {signal: controller.signal}).then(({data}) => {
      if (!controller.signal.aborted) setChats(Array.isArray(data.chats) ? data.chats : []);
    }).catch(() => { if (!controller.signal.aborted) setLoadError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [connected, retry]);

  const connect = async () => {
    if (running.current || !/^-\d+$/.test(chatId.trim())) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const {data} = await apiClient.post('/api/v1/telegram-access/chats/connect', {telegram_chat_id: chatId.trim()});
      if (!locked) onSelect(data.id);
      setChatId('');
      setRetry(v => v + 1);
    } catch (reason) {
      setError(getApiErrorMessage(reason) || 'Could not verify this private chat.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <TelegramIdentityPanel onConnected={onConnected} />
      {connected && (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="telegram-chat-select" className="text-sm font-medium"><Trans message="Private group or channel" /></label>
            <select id="telegram-chat-select" className="min-h-11 w-full rounded-input border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring" disabled={locked || loading || loadError}
              value={selected ?? ''} onChange={event => onSelect(Number(event.target.value))}>
              <option value="" disabled>{loading ? 'Loading chats...' : 'Choose a connected chat'}</option>
              {selected !== null && !chats.some(chat => chat.id === selected) && <option value={selected}>Connected chat #{selected}</option>}
              {chats.map(chat => <option key={chat.id} value={chat.id} disabled={!chat.verified_at || !!chat.disconnected_at}>
                {chat.display_name || (chat.chat_type === 'channel' ? 'Channel' : 'Group') + ' #' + chat.id}{chat.disconnected_at ? ' (disconnected)' : ''}
              </option>)}
            </select>
            {locked && <p className="text-xs text-muted-foreground"><Trans message="The chat is fixed for this offer to protect existing purchases." /></p>}
            {loadError && <p role="alert" className="text-sm"><Trans message="Could not load connected chats." /> <Button type="button" size="sm" variant="outline" onClick={() => setRetry(v => v + 1)}><Trans message="Retry" /></Button></p>}
          </div>
          <div className="rounded-card border border-border p-3 flex flex-col gap-3">
            <h3 className="text-sm font-medium"><Trans message="Connect a private chat" /></h3>
            <p className="text-sm text-muted-foreground"><Trans message="Use a private channel or supergroup you own. Add the Linket Access bot as an administrator with invitation and member-management permissions." /> {username && <span className="font-medium break-all">@{username}</span>}</p>
            <label htmlFor="telegram-numeric-chat-id" className="text-sm font-medium"><Trans message="Telegram chat ID" /></label>
            <Input id="telegram-numeric-chat-id" value={chatId} onChange={event => setChatId(event.target.value)} placeholder="-100…" className="min-h-11" />
            <p className="text-xs text-muted-foreground"><Trans message="Enter the numeric ID of the private chat. Linket verifies ownership and permissions before connecting it." /></p>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="button" variant="outline" className="w-fit min-h-11" disabled={busy || !/^-\d+$/.test(chatId.trim())} onClick={() => void connect()}><Trans message="Verify and connect chat" /></Button>
          </div>
        </>
      )}
    </div>
  );
}
