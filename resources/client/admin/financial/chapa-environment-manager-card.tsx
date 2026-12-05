import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage, parseApiError} from '@common/http/errors/parsed-api-error';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Field} from '@shadcn/forms/field';
import {Input} from '@shadcn/forms/input/input';
import {Switch} from '@shadcn/forms/switch/switch';
import {Trans} from '@ui/i18n/trans';
import {useCallback, useEffect, useState} from 'react';

type Mode = 'test' | 'live';
type ProfileStatus = {
  mode: Mode;
  configured: boolean;
  webhook_configured: boolean;
  approval_configured: boolean;
  public_key_masked: string | null;
};
type EnvironmentStatus = {
  active_mode: Mode | 'unconfigured';
  api_version: string;
  checkout_enabled: boolean;
  subscription_payments_enabled: boolean;
  live_switch_allowed: boolean;
  live_payouts_enabled: boolean;
  profiles: Record<Mode, ProfileStatus>;
  in_flight: Record<string, number>;
  webhook_url: string;
  transfer_approval_url: string;
};
type ConfirmationAction = 'switch' | 'enable';

const url = '/api/v1/admin/billing/chapa';
const emptyFields = () => ({
  public_key: '', secret_key: '', webhook_secret: '', transfer_approval_secret: '',
});

export function ChapaEnvironmentManagerCard({onUpdated}: {onUpdated: () => void}) {
  const [status, setStatus] = useState<EnvironmentStatus>();
  const [selected, setSelected] = useState<Mode>('test');
  const [fields, setFields] = useState(emptyFields);
  const [action, setAction] = useState<ConfirmationAction | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [errorArea, setErrorArea] = useState<'checkout' | 'credentials' | 'subscription'>('checkout');
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async (initialize = false) => {
    const response = await apiClient.get(url + '/environments');
    const data = response.data.data as EnvironmentStatus;
    setStatus(data);
    if (initialize && data.active_mode !== 'unconfigured') setSelected(data.active_mode);
    onUpdated();
  }, [onUpdated]);

  useEffect(() => {
    let alive = true;
    apiClient.get(url + '/environments')
      .then(response => {
        if (!alive) return;
        const data = response.data.data as EnvironmentStatus;
        setStatus(data);
        if (data.active_mode !== 'unconfigured') setSelected(data.active_mode);
      })
      .catch(reason => { if (alive) setError(chapaError(reason)); });
    return () => { alive = false; };
  }, []);

  const selectMode = (mode: Mode) => {
    setSelected(mode);
    setEditing(false);
    setFields(emptyFields());
    setAction(null);
    setPassword('');
    setConfirmation('');
    setNotice('');
    setError('');
  };

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    const values = Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== ''),
    );
    if (Object.keys(values).length === 0) return;
    setSaving(true);
    setError('');
    setErrorArea('credentials');
    setNotice('');
    try {
      await apiClient.put(url + '/environments/' + selected, values);
      setFields(emptyFields());
      await load();
      setNotice('Chapa ' + selected.toUpperCase() + ' credentials stored securely.');
    } catch (reason) {
      setError(chapaError(reason));
    } finally {
      setSaving(false);
    }
  };

  const submitAction = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!status || !action) return;
    setErrorArea('checkout');
    setSaving(true);
    setError('');
    try {
      const endpoint = action === 'switch' ? '/activate' : '/enable';
      const body = {admin_password: password, confirmation, ...(action === 'switch' ? {mode: selected} : {})};
      await apiClient.post(url + endpoint, body);
      await load();
      setAction(null);
      setPassword('');
      setConfirmation('');
      setNotice(action === 'switch'
        ? 'Merchant mode changed. Checkout is paused until separately enabled.'
        : 'Checkout is enabled in the selected environment.');
    } catch (reason) {
      setError(chapaError(reason));
    } finally {
      setSaving(false);
    }
  };

  const pause = async () => {
    setErrorArea('checkout');
    setSaving(true);
    setError('');
    try {
      await apiClient.post(url + '/pause');
      await load();
      setNotice('Checkout paused. Existing orders and payouts were not modified.');
    } catch (reason) {
      setError(chapaError(reason));
    } finally {
      setSaving(false);
    }
  };

  const toggleSubscriptions = async (enabled: boolean) => {
    setErrorArea('subscription');
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await apiClient.put(url + '/subscriptions', {enabled});
      setStatus(response.data.data as EnvironmentStatus);
    } catch (reason) {
      setError(chapaError(reason));
    } finally {
      setSaving(false);
    }
  };

  if (!status) {
    return <Card.Root><Card.Content><p role={error ? 'alert' : 'status'} className="text-sm">{error || 'Loading Chapa environments...'}</p></Card.Content></Card.Root>;
  }

  const profile = status.profiles[selected];
  const inFlight = Object.values(status.in_flight).reduce((total, count) => total + count, 0);
  const switching = selected !== status.active_mode;
  const expected = action === 'switch'
    ? 'SWITCH TO ' + selected.toUpperCase()
    : 'ENABLE ' + selected.toUpperCase() + ' CHECKOUT';
  const blockedLive = selected === 'live' && !status.live_switch_allowed;
  const blockedPayouts = switching && selected === 'live' && status.live_payouts_enabled;
  const rotationBlocked = !switching && inFlight > 0;
  const canSave = Object.values(fields).some(Boolean) && !saving && !rotationBlocked;
  const ready = profile.configured && profile.webhook_configured && profile.approval_configured;

  const openAction = (next: ConfirmationAction) => {
    setError('');
    setNotice('');
    setErrorArea('checkout');
    setAction(next);
    setConfirmation('');
    setPassword('');
  };

  return (
    <Card.Root className="min-w-0">
      <Card.Header>
        <Card.Title><Trans message="Platform Chapa environments" /></Card.Title>
        <Card.Description><Trans message="Manage checkout, subscriptions and shared Chapa credentials." /></Card.Description>
      </Card.Header>
      <Card.Content className="space-y-4 max-sm:px-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span><Trans message="Active environment" />: <strong className="uppercase">{status.active_mode}</strong></span>
          <Badge variant={status.checkout_enabled ? 'positive' : 'secondary'}>
            {status.checkout_enabled ? 'Checkout enabled' : 'Checkout paused'}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Chapa merchant environment">
          {(['test', 'live'] as const).map(mode => (
            <Button key={mode} type="button" size="sm" disabled={saving}
              variant={selected === mode ? 'default' : 'outline'}
              aria-pressed={selected === mode} onClick={() => selectMode(mode)}>
              {mode.toUpperCase()} {status.active_mode === mode ? '(active)' : ''}
            </Button>
          ))}
        </div>

        <section aria-label="Checkout controls" className="space-y-3 border-t border-border pt-4">
          <h3 className="text-sm font-semibold"><Trans message="Controlled checkout activation" /></h3>
          {switching && <p className="text-sm text-muted-foreground"><Trans message="Switching environments pauses checkout. Enable it again after switching." /></p>}
          {switching && inFlight > 0 && <p className="text-sm text-destructive">{inFlight} unresolved payment/withdrawal records must be resolved before switching.</p>}
          {(switching || !status.checkout_enabled) && !ready && <p className="text-sm text-muted-foreground"><Trans message="Complete the selected environment credentials below first." /></p>}
          {(switching || !status.checkout_enabled) && blockedLive && <p className="text-sm text-destructive"><Trans message="LIVE checkout requires operator approval and the server release flag." /></p>}
          {(switching || !status.checkout_enabled) && blockedPayouts && (
            <p className="text-sm text-destructive"><Trans message="Switching to LIVE is blocked while live payouts are enabled. Ask the server operator to review CHAPA_V1_PAYOUTS_ENABLED before changing environments." /></p>
          )}
          {error && errorArea === 'checkout' && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {notice && errorArea === 'checkout' && <p role="status" className="text-sm text-positive">{notice}</p>}
          <div className="flex flex-wrap gap-2">
            {switching && (
              <Button type="button" size="sm" disabled={saving || !ready || inFlight > 0 || blockedLive || blockedPayouts}
                onClick={() => openAction('switch')}>Switch to {selected.toUpperCase()}</Button>
            )}
            {!switching && !status.checkout_enabled && (
              <Button type="button" size="sm" disabled={saving || !ready || blockedLive || blockedPayouts}
                onClick={() => openAction('enable')}>Enable {selected.toUpperCase()} checkout</Button>
            )}
            {status.checkout_enabled && (
              <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void pause()}>Pause checkout</Button>
            )}
          </div>
          {action && (
            <form onSubmit={submitAction} className="space-y-3 rounded-input border p-3">
              <p className="text-sm">Type <strong>{expected}</strong> and confirm with your administrator password.</p>
              <Field.Root>
                <Field.Label>Confirmation phrase</Field.Label>
                <Input value={confirmation} onChange={e => setConfirmation(e.target.value)} autoComplete="off" />
              </Field.Root>
              <Field.Root>
                <Field.Label>Administrator password</Field.Label>
                <Input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" />
              </Field.Root>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={saving || confirmation !== expected || !password || blockedLive || blockedPayouts || !ready || (action === 'switch' && inFlight > 0)}>{saving ? 'Checking...' : 'Confirm'}</Button>
                <Button type="button" variant="outline" disabled={saving} onClick={() => { setAction(null); setPassword(''); setConfirmation(''); setError(''); }}>Cancel</Button>
              </div>
            </form>
          )}
        </section>

        <section aria-label="Subscription controls" className="space-y-2 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium"><Trans message="Subscription payments" /></p>
              <p className="text-xs text-muted-foreground">
                {status.subscription_payments_enabled
                  ? status.checkout_enabled ? 'Accepting new Pro payments and renewals.' : 'Enabled, but platform checkout is paused.'
                  : 'New Pro payments and renewals are disabled.'}
              </p>
            </div>
            <Switch aria-label="Subscription payments" checked={status.subscription_payments_enabled} disabled={saving}
              onCheckedChange={enabled => void toggleSubscriptions(enabled)} />
          </div>
          {error && errorArea === 'subscription' && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </section>

        <section aria-label="Chapa credentials" className="space-y-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">{selected.toUpperCase()} credentials</h3>
            <Button type="button" variant="outline" size="sm" aria-expanded={editing} disabled={saving}
              onClick={() => { setEditing(!editing); setFields(emptyFields()); setError(''); setNotice(''); }}>
              {editing ? 'Close credentials' : ready ? 'Edit credentials' : 'Set up credentials'}
            </Button>
          </div>
          <dl className="divide-y divide-border text-sm">
            <StatusLine label="Merchant keys" ok={profile.configured} />
            <StatusLine label="Webhook signing" ok={profile.webhook_configured} />
            <StatusLine label="Transfer approval" ok={profile.approval_configured} />
          </dl>
          {rotationBlocked && editing && <p className="text-sm text-destructive">{inFlight} unresolved payment/withdrawal records must be resolved before editing active credentials.</p>}
          {error && errorArea === 'credentials' && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {notice && errorArea === 'credentials' && <p role="status" className="text-sm text-positive">{notice}</p>}
          {editing && (
            <form onSubmit={saveProfile} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <ProfileInput label="Public key" value={fields.public_key} onChange={value => setFields(v => ({...v, public_key: value}))}
              placeholder={profile.public_key_masked || (selected === 'test' ? 'CHAPUBK_TEST-...' : 'CHAPUBK-...')} />
            <ProfileInput label="Merchant secret key" type="password" value={fields.secret_key}
              onChange={value => setFields(v => ({...v, secret_key: value}))}
              placeholder={profile.configured ? '••••••••••••' : selected === 'test' ? 'CHASECK_TEST-...' : 'CHASECK-...'} />
            <ProfileInput label="Payment webhook secret" type="password" value={fields.webhook_secret}
              onChange={value => setFields(v => ({...v, webhook_secret: value}))}
              placeholder={profile.webhook_configured ? '••••••••••••' : 'Webhook signature secret'} />
            <ProfileInput label="Transfer approval secret" type="password" value={fields.transfer_approval_secret}
              onChange={value => setFields(v => ({...v, transfer_approval_secret: value}))}
              placeholder={profile.approval_configured ? '••••••••••••' : 'Separate Chapa approval secret'} />
          </div>
          <p className="text-xs text-muted-foreground">
            Use matching Chapa v1 keys. Leave existing fields blank to keep their saved values.
          </p>
          <Button type="submit" size="sm" disabled={!canSave}>
            {saving ? 'Saving...' : 'Save ' + selected.toUpperCase() + ' configuration'}
          </Button>
        </form>
          )}
          <details className="min-w-0 text-sm">
            <summary className="cursor-pointer py-2 font-medium"><Trans message="Callback URLs" /></summary>
            <div className="space-y-3 pt-2">
              <CallbackUrl label="Payment webhook URL" value={status.webhook_url} />
              <CallbackUrl label="Transfer approval URL" value={status.transfer_approval_url} />
              <p className="text-xs text-muted-foreground"><Trans message="Register these URLs in Chapa. Configured credentials do not confirm callback acceptance." /></p>
            </div>
          </details>
        </section>
      </Card.Content>
    </Card.Root>
  );
}

function chapaError(reason: unknown): string {
  const errors = Object.values(parseApiError(reason).errors).flat();
  return errors[0] || getApiErrorMessage(reason);
}

function StatusLine({label, ok}: {label: string; ok: boolean}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{ok ? 'Configured' : 'Missing'}</dd>
    </div>
  );
}

function CallbackUrl({label, value}: {label: string; value: string}) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-muted-foreground">{label}</p>
      <code className="block break-all rounded-input bg-muted p-2 text-xs">{value}</code>
    </div>
  );
}

function ProfileInput({label, value, onChange, placeholder, type = 'text'}: {
  label: string; value: string; onChange: (value: string) => void; placeholder: string; type?: string;
}) {
  return (
    <Field.Root className="min-w-0">
      <Field.Label>{label}</Field.Label>
      <Input type={type} autoComplete={type === 'password' ? 'new-password' : 'off'}
        spellCheck={false} value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} />
    </Field.Root>
  );
}
