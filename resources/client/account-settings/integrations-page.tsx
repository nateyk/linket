import {AccountSettingsPageLayout} from '@app/account-settings/account-settings-page-layout';
import {ChatGptIntegrationPanel} from '@app/account-settings/chatgpt-integration-panel';
import {AccountSettingsPanel} from '@common/auth/ui/account-settings/account-settings-panel';
import {apiClient} from '@common/http/query-client';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {AlertDialog} from '@shadcn/alert-dialog/alert-dialog';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Dropdown} from '@shadcn/dropdown/dropdown';
import {Switch} from '@shadcn/forms/switch/switch';
import {Spinner} from '@shadcn/spinner/spinner';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {
  EllipsisIcon,
  ExternalLinkIcon,
  RefreshCwIcon,
  SendIcon,
  UnplugIcon,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {
  IntegrationHeading,
  TelegramIcon,
} from '@app/account-settings/integration-marks';

type PreferenceKey =
  | 'verified_sales'
  | 'service_inquiries'
  | 'product_moderation'
  | 'payment_disputes'
  | 'pro_billing'
  | 'identity_verification'
  | 'payout_accounts'
  | 'withdrawals'
  | 'support_updates'
  | 'admin_product_reviews'
  | 'admin_kyc_reviews'
  | 'admin_payout_reviews'
  | 'admin_finance_incidents'
  | 'admin_support'
  | 'admin_operations';

type TelegramState = {
  enabled: boolean;
  connected: boolean;
  username: string | null;
  connected_at: string | null;
  last_seen_at: string | null;
  bot_username: string;
  notifications_enabled: boolean;
  delivery_status?: 'healthy' | 'attention_required' | 'unknown';
  last_delivery_at?: string | null;
  last_failed_at?: string | null;
  preferences: Partial<Record<PreferenceKey, boolean>>;
};

const preferenceRows: {
  key: PreferenceKey;
  label: string;
  description: string;
}[] = [
  {
    key: 'verified_sales',
    label: 'Verified sales',
    description:
      'Receive a Telegram notification after Linket verifies and completes a sale.',
  },
  {
    key: 'service_inquiries',
    label: 'Service inquiries',
    description: 'Know when a customer sends a new service inquiry.',
  },
  {
    key: 'product_moderation',
    label: 'Product moderation',
    description: 'Receive product approval, rejection and review updates.',
  },
  {
    key: 'payment_disputes',
    label: 'Payment disputes',
    description: 'Receive creator-side dispute status changes.',
  },
  {
    key: 'pro_billing',
    label: 'Pro billing reminders',
    description:
      'Receive Pro activation, renewal, past-due and expiry updates.',
  },
  {
    key: 'identity_verification',
    label: 'Identity verification',
    description: 'Receive updates on your identity review.',
  },
  {
    key: 'payout_accounts',
    label: 'Payout accounts',
    description: 'Receive updates when your payout account is reviewed.',
  },
  {
    key: 'withdrawals',
    label: 'Withdrawals',
    description: 'Follow withdrawal requests and verified settlement.',
  },
  {
    key: 'support_updates',
    label: 'Support updates',
    description: 'Know when support replies to your ticket.',
  },
  {
    key: 'admin_product_reviews',
    label: 'Product reviews',
    description: 'See products and courses submitted for review.',
  },
  {
    key: 'admin_kyc_reviews',
    label: 'Identity reviews',
    description: 'See new identity verification requests.',
  },
  {
    key: 'admin_payout_reviews',
    label: 'Payout account reviews',
    description: 'See payout accounts awaiting review.',
  },
  {
    key: 'admin_finance_incidents',
    label: 'Finance alerts',
    description: 'Receive actionable withdrawal, payment and dispute alerts.',
  },
  {
    key: 'admin_support',
    label: 'Platform support',
    description:
      'Receive new platform ticket alerts for your support subscriptions.',
  },
  {
    key: 'admin_operations',
    label: 'Operations alerts',
    description: 'Receive incident and recovery alerts.',
  },
];

export function Component() {
  const {trans} = useTrans();
  const [telegram, setTelegram] = useState<TelegramState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [testResult, setTestResult] = useState<
    'sent' | 'failed' | 'refresh_failed' | null
  >(null);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  const load = useCallback(async (silent = false): Promise<boolean> => {
    setError(false);
    try {
      const response = await apiClient.get('/api/v1/integrations/telegram');
      setTelegram(response.data.telegram);
      return true;
    } catch {
      if (!silent) setError(true);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const connect = async () => {
    setBusy(true);
    setError(false);
    try {
      const response = await apiClient.post(
        '/api/v1/integrations/telegram/connect',
      );
      const url = response.data.telegram.connect_url as string;
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const savePreferences = async (patch: {
    notifications_enabled?: boolean;
    preferences?: TelegramState['preferences'];
  }) => {
    if (!telegram?.connected || busy) return;

    const previous = telegram;
    setBusy(true);
    setTelegram({
      ...telegram,
      notifications_enabled:
        patch.notifications_enabled ?? telegram.notifications_enabled,
      preferences: {...telegram.preferences, ...patch.preferences},
    });
    setSaved(false);
    setTestResult(null);
    setError(false);

    try {
      const response = await apiClient.patch(
        '/api/v1/integrations/telegram',
        patch,
      );
      setTelegram(response.data.telegram);
      setSaved(true);
    } catch {
      setTelegram(previous);
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    setError(false);
    setSaved(false);
    setTestResult(null);
    try {
      await apiClient.post('/api/v1/integrations/telegram/test');
      const refreshed = await load(true);
      setTestResult(refreshed ? 'sent' : 'refresh_failed');
    } catch {
      await load(true);
      setTestResult('failed');
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    setError(false);
    try {
      await apiClient.delete('/api/v1/integrations/telegram');
      setDisconnectOpen(false);
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <StaticPageTitle>
        <Trans message="Integrations" />
      </StaticPageTitle>
      <AccountSettingsPageLayout title={<Trans message="Integrations" />}>
        <AccountSettingsPanel
          id="telegram"
          title={
            <IntegrationHeading
              icon={TelegramIcon}
              title="Telegram"
              description="Linket notifications in a private chat."
            />
          }
          titleSuffix={
            telegram ? (
              <Badge
                variant={
                  telegram.enabled && telegram.connected
                    ? 'positive'
                    : 'outline'
                }
              >
                {telegram.enabled && telegram.connected ? (
                  <Trans message="Connected" />
                ) : telegram.enabled ? (
                  <Trans message="Not connected" />
                ) : (
                  <Trans message="Unavailable" />
                )}
              </Badge>
            ) : null
          }
        >
          {loading ? (
            <div className="flex min-h-28 items-center justify-center">
              <Spinner />
            </div>
          ) : error && !telegram ? (
            <div className="flex flex-col gap-3">
              <p role="alert" className="text-sm text-destructive">
                <Trans message="Unable to load Telegram settings. Try again." />
              </p>
              <Button variant="outline" onClick={() => void load()}>
                <RefreshCwIcon />
                <Trans message="Try again" />
              </Button>
            </div>
          ) : telegram ? (
            <div className="flex flex-col gap-5">
              {!telegram.enabled ? (
                <p className="text-sm text-muted-foreground">
                  <Trans message="Telegram notifications are not available right now." />
                </p>
              ) : telegram.connected ? (
                <>
                  <div className="divide-y rounded-card-sm border">
                    <PreferenceRow
                      label="Telegram notifications"
                      description={
                        telegram.username ? (
                          <>
                            <Trans message="Private chat" />{' '}
                            <span className="wrap-anywhere">@{telegram.username}</span>
                          </>
                        ) : (
                          <Trans message="Connected private chat" />
                        )
                      }
                      checked={telegram.notifications_enabled}
                      disabled={busy}
                      onChange={checked =>
                        void savePreferences({notifications_enabled: checked})
                      }
                    />
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void sendTest()}
                      >
                        <SendIcon data-icon="inline-start" />
                        <Trans message="Send test" />
                      </Button>
                      <Dropdown.Root>
                        <Dropdown.Trigger
                          render={<Button variant="ghost" size="icon" />}
                          aria-label={trans({
                            message: 'Telegram connection actions',
                          })}
                          disabled={busy}
                        >
                          <EllipsisIcon />
                        </Dropdown.Trigger>
                        <Dropdown.Content align="end">
                          <Dropdown.Item onClick={() => void load()}>
                            <RefreshCwIcon />
                            <Trans message="Refresh" />
                          </Dropdown.Item>
                          <Dropdown.Item onClick={() => void connect()}>
                            <ExternalLinkIcon />
                            <Trans message="Reconnect" />
                          </Dropdown.Item>
                          <Dropdown.Separator />
                          <Dropdown.Item
                            variant="destructive"
                            onClick={() => setDisconnectOpen(true)}
                          >
                            <UnplugIcon />
                            <Trans message="Disconnect Telegram" />
                          </Dropdown.Item>
                        </Dropdown.Content>
                      </Dropdown.Root>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 px-1">
                    <div className="flex flex-col gap-1">
                      <p className="text-sm font-medium">
                        <Trans message="Delivery status" />
                      </p>
                      <p className="text-sm">
                        {telegram.delivery_status === 'healthy' ? (
                          <Trans message="Last recorded delivery succeeded" />
                        ) : telegram.delivery_status ===
                          'attention_required' ? (
                          <Trans message="Delivery needs attention" />
                        ) : (
                          <Trans message="No delivery recorded yet" />
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {telegram.delivery_status === 'attention_required' ? (
                          <Trans message="Open your bot chat, unblock the bot if needed, and send a test." />
                        ) : telegram.delivery_status !== 'healthy' ? (
                          <Trans message="Send a test to check that Telegram can receive messages." />
                        ) : null}
                      </p>
                    </div>
                    {telegram.last_delivery_at || telegram.last_failed_at ? (
                      <dl className="flex flex-col gap-2 border-t pt-3 text-sm">
                        {telegram.last_delivery_at ? (
                          <div className="flex flex-wrap justify-between gap-2">
                            <dt className="text-muted-foreground">
                              <Trans message="Last successful delivery" />
                            </dt>
                            <dd>
                              <FormattedDate
                                date={telegram.last_delivery_at}
                                preset="timestamp"
                              />
                            </dd>
                          </div>
                        ) : null}
                        {telegram.last_failed_at ? (
                          <div className="flex flex-wrap justify-between gap-2">
                            <dt className="text-muted-foreground">
                              <Trans message="Last failed delivery" />
                            </dt>
                            <dd>
                              <FormattedDate
                                date={telegram.last_failed_at}
                                preset="timestamp"
                              />
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                    ) : null}
                  </div>

                  {telegram.notifications_enabled && (
                    <div className="divide-y rounded-card-sm border">
                      {[false, true].map(admin => {
                        const rows = preferenceRows.filter(
                          row =>
                            row.key.startsWith('admin_') === admin &&
                            row.key in telegram.preferences,
                        );
                        return rows.length ? (
                          <div className="divide-y" key={String(admin)}>
                            <p className="px-4 py-3 text-sm font-medium">
                              {admin ? (
                                <Trans message="Admin alerts" />
                              ) : (
                                <Trans message="Creator updates" />
                              )}
                            </p>
                            {rows.map(row => (
                              <PreferenceRow
                                key={row.key}
                                label={row.label}
                                description={row.description}
                                checked={telegram.preferences[row.key] ?? false}
                                disabled={
                                  busy || !telegram.notifications_enabled
                                }
                                onChange={checked =>
                                  void savePreferences({
                                    preferences: {[row.key]: checked},
                                  })
                                }
                              />
                            ))}
                          </div>
                        ) : null;
                      })}
                    </div>
                  )}

                  {saved ? (
                    <p role="status" className="text-sm text-positive">
                      <Trans message="Telegram notification preferences updated." />
                    </p>
                  ) : null}
                  {testResult === 'sent' ? (
                    <p role="status" className="text-sm text-positive">
                      <Trans message="Test notification sent." />
                    </p>
                  ) : testResult === 'failed' ? (
                    <p role="alert" className="text-sm text-destructive">
                      <Trans message="Could not confirm the test was sent. Refresh to update delivery status." />
                    </p>
                  ) : testResult === 'refresh_failed' ? (
                    <p role="alert" className="text-sm text-destructive">
                      <Trans message="Test sent, but delivery status could not be refreshed." />
                    </p>
                  ) : null}
                  {error ? (
                    <p role="alert" className="text-sm text-destructive">
                      <Trans message="Unable to update Telegram. Try again." />
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="flex flex-col gap-3">
                  {error ? (
                    <p role="alert" className="text-sm text-destructive">
                      <Trans message="Unable to open Telegram right now. Try again." />
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="text-sm font-semibold">
                        <Trans message="Connect your Telegram account" />
                      </p>
                      <p className="max-w-2xl text-sm text-muted-foreground">
                        <Trans message="Choose which Linket updates reach your private chat." />
                      </p>
                    </div>
                    <Button disabled={busy} onClick={() => void connect()}>
                      <TelegramIcon />
                      <Trans message="Connect Telegram" />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </AccountSettingsPanel>
        <ChatGptIntegrationPanel />

        <AlertDialog.Root
          open={disconnectOpen}
          onOpenChange={setDisconnectOpen}
        >
          <AlertDialog.Portal>
            <AlertDialog.Backdrop />
            <AlertDialog.Content>
              <AlertDialog.Header>
                <AlertDialog.Title>
                  <Trans message="Disconnect Telegram?" />
                </AlertDialog.Title>
                <AlertDialog.Description>
                  <Trans message="Linket will stop sending Telegram notifications until you connect Telegram again." />
                </AlertDialog.Description>
              </AlertDialog.Header>
              <AlertDialog.Footer>
                <AlertDialog.Cancel disabled={busy}>
                  <Trans message="Cancel" />
                </AlertDialog.Cancel>
                <AlertDialog.Action
                  color="danger"
                  disabled={busy}
                  onClick={() => void disconnect()}
                >
                  <Trans message="Disconnect Telegram" />
                </AlertDialog.Action>
              </AlertDialog.Footer>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </AccountSettingsPageLayout>
    </>
  );
}

function PreferenceRow({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: React.ReactNode;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-3 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-medium">
          <Trans message={label} />
        </p>
        <p className="text-sm leading-5 text-muted-foreground">
          {typeof description === 'string' ? (
            <Trans message={description} />
          ) : (
            description
          )}
        </p>
      </div>
      <Switch
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}
