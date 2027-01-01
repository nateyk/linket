import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Switch} from '@shadcn/forms/switch/switch';
import {Spinner} from '@shadcn/spinner/spinner';
import {Table} from '@shadcn/table/table';
import {Tabs} from '@shadcn/tabs/tabs';
import {Trans} from '@ui/i18n/trans';
import {formatMoney} from '@ui/i18n/format-money';
import {
  BanknoteIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  CoinsIcon,
  CreditCardIcon,
  PlayIcon,
  ScaleIcon,
} from 'lucide-react';
import {useCallback, useEffect, useState} from 'react';
import {Link} from 'react-router';
import {CurrencySettingsCard} from './currency-settings-card';
import {ChapaPayoutReadinessCard} from './chapa-payout-readiness-card';
import {ChapaEnvironmentManagerCard} from './chapa-environment-manager-card';

type Tab = 'chapa' | 'currency' | 'payout-methods' | 'commission' | 'reconciliation';

type PayoutDestination = {
  code: string;
  name: string;
  type: string;
  method: string;
  provider_available: boolean;
  provider_bank_id: number | null;
  admin_enabled: boolean;
  enabled: boolean;
  minimum_amount_cents: number | null;
  maximum_amount_cents: number | null;
};

const financialSummaryUrl = '/api/v1/admin/marketplace/financial-summary';
const reconcileUrl = '/api/v1/admin/marketplace/reconcile';
const payoutPolicyUrl = '/api/v1/admin/marketplace/payout-policy';

type ReconciliationData = {
  ledger_audit: {
    is_balanced: boolean;
    total_debits_cents: number;
    total_credits_cents: number;
    clearing_balance_cents: number;
    total_creator_liabilities_cents: number;
    platform_commission_cents: number;
    total_disbursed_cents: number;
    negative_balances_count: number;
    issues_count: number;
  };
  pending_action_counts: {
    stale_payment_attempts: number;
    stale_payout_intents: number;
    matured_escrow_orders: number;
    deficit_creators: number;
  };
};

export function Component() {
  const [tab, setTab] = useState<Tab>('chapa');

  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <div className="flex-1 min-w-0">
          <DashboardLayout.SectionTitle>
            <span className="sm:hidden"><Trans message="Financial settings" /></span>
            <span className="hidden sm:inline"><Trans message="Financial settings & operations" /></span>
          </DashboardLayout.SectionTitle>
          <p className="mt-0.5 hidden text-sm text-muted-foreground lg:block">
            <Trans message="Manage platform payments, currency formatting, withdrawal rules, commission policies, and ledger reconciliation." />
          </p>
        </div>
        <Button variant="outline" className="shrink-0 max-sm:size-9 max-sm:p-0" nativeButton={false} render={<Link to="/admin/withdrawals" aria-label="Withdrawals dashboard" />}>
          <CreditCardIcon />
          <span className="max-sm:hidden"><Trans message="Withdrawals dashboard" /></span>
        </Button>
      </DashboardLayout.SectionHeader>
      <DashboardLayout.SectionContent className="overflow-y-auto">
        <div className="mx-auto w-full min-w-0 max-w-6xl space-y-6 px-3 py-4 sm:px-4 sm:py-5">
          <Tabs.Root value={tab} onValueChange={v => setTab(v as Tab)} className="gap-6">
            <div className="max-w-full min-w-0 overflow-x-auto border-b border-border">
              <Tabs.List variant="line" className="w-max justify-start">
                <Tabs.Tab value="chapa" className="flex-none">
                  <CreditCardIcon className="size-4" />
                  <Trans message="Platform Chapa" />
                </Tabs.Tab>
                <Tabs.Tab value="currency" className="flex-none">
                  <CoinsIcon className="size-4" />
                  <Trans message="Default currency" />
                </Tabs.Tab>
                <Tabs.Tab value="payout-methods" className="flex-none">
                  <CoinsIcon className="size-4" />
                  <Trans message="Payout methods" />
                </Tabs.Tab>
                <Tabs.Tab value="commission" className="flex-none">
                  <BanknoteIcon className="size-4" />
                  <Trans message="Commissions & policy" />
                </Tabs.Tab>
                <Tabs.Tab value="reconciliation" className="flex-none">
                  <ScaleIcon className="size-4" />
                  <Trans message="Ledger audit & reconciliation" />
                </Tabs.Tab>
              </Tabs.List>
            </div>

            <Tabs.Panel value="chapa">
              <ChapaPlatformGatewayTab />
            </Tabs.Panel>
            <Tabs.Panel value="currency">
              <CurrencySettingsCard />
            </Tabs.Panel>
            <Tabs.Panel value="payout-methods">
              <PayoutMethodsTab />
            </Tabs.Panel>
            <Tabs.Panel value="commission">
              <CommissionPoliciesTab />
            </Tabs.Panel>
            <Tabs.Panel value="reconciliation">
              <ReconciliationAuditTab />
            </Tabs.Panel>
          </Tabs.Root>
        </div>
      </DashboardLayout.SectionContent>
    </DashboardLayout.MainSection>
  );
}

function ChapaPlatformGatewayTab() {
  const [revision, setRevision] = useState(0);

  return (
    <div className="space-y-4">
      <ChapaEnvironmentManagerCard onUpdated={() => setRevision(current => current + 1)} />
      <ChapaPayoutReadinessCard key={revision} />
    </div>
  );
}

function PayoutMethodsTab() {
  const [destinations, setDestinations] = useState<PayoutDestination[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [providerUnavailable, setProviderUnavailable] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await apiClient.get('/api/v1/admin/financial/chapa-payout-destinations');
      const rows = response.data?.data;
      if (!Array.isArray(rows)) throw new Error('Invalid Chapa payout catalog response');
      setDestinations(rows);
      setProviderUnavailable(!!response.data?.provider_unavailable);
      setError(undefined);
    } catch (reason: unknown) {
      setProviderUnavailable(true);
      setError(getApiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const toggle = async (destination: PayoutDestination, enabled: boolean) => {
    setBusyCode(destination.code);
    setError(undefined);
    try {
      await apiClient.put(
        '/api/v1/admin/financial/chapa-payout-destinations/' + destination.code,
        {enabled},
      );
      await load();
    } catch (reason: unknown) {
      setError(getApiErrorMessage(reason));
    } finally {
      setBusyCode(null);
    }
  };

  const renderRow = (destination: PayoutDestination) => (
    <div key={destination.code} className="flex min-w-0 flex-wrap items-center gap-3 border-b border-border/70 py-3 last:border-b-0 sm:flex-nowrap">
      <div className="min-w-0 flex-1">
        <div className="font-medium">{destination.name}</div>
        <div className="text-xs text-muted-foreground">
          {destination.code}
          {destination.provider_bank_id ? ' · Chapa ID ' + destination.provider_bank_id : ''}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {providerUnavailable
          ? <Badge variant="outline"><Trans message="Availability unknown" /></Badge>
          : destination.provider_available
          ? <Badge variant="positive"><Trans message="Available at Chapa" /></Badge>
          : <Badge variant="outline"><Trans message="Temporarily unavailable at Chapa" /></Badge>}
        <Switch
          aria-label={destination.name + ' payouts'}
          checked={destination.admin_enabled}
          disabled={busyCode !== null || providerUnavailable || !destination.provider_available}
          onCheckedChange={enabled => void toggle(destination, enabled)}
        />
      </div>
    </div>
  );

  if (loading) return <TabLoadingSpinner />;

  return (
    <Card.Root>
      <Card.Header>
        <Card.Title><Trans message="Chapa payout destinations" /></Card.Title>
        <Card.Description>
          <Trans message="Enable each supported bank or wallet individually. The switch shows Linket configuration, and the status shows Chapa catalog availability. Availability is not a guarantee of settlement." />
        </Card.Description>
      </Card.Header>
      <Card.Content className="space-y-5">
        <Button variant="outline" size="sm" disabled={busyCode !== null} onClick={() => void load()}><Trans message="Refresh availability" /></Button>
        {providerUnavailable && (
          <p role="status" className="text-sm text-muted-foreground">
            <Trans message="Chapa bank availability could not be checked. No unavailable destination can be enabled until the catalog recovers." />
          </p>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div>
          <h3 className="mb-1 text-sm font-semibold"><Trans message="Banks" /></h3>
          <div className="border-t border-border">
            {destinations.filter(row => row.method === 'bank_transfer').map(renderRow)}
          </div>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-semibold"><Trans message="Mobile money wallets" /></h3>
          <div className="border-t border-border">
            {destinations.filter(row => row.method !== 'bank_transfer').map(renderRow)}
          </div>
        </div>
        {destinations.length === 0 && <p className="text-sm text-muted-foreground"><Trans message="No Chapa payout destinations are configured." /></p>}
        <p className="text-xs text-muted-foreground">
          <Trans message="Payout hold days and the global minimum withdrawal amount are configured in Commissions & policy. Approval and verified settlement remain mandatory." />
        </p>
      </Card.Content>
    </Card.Root>
  );
}

function CommissionPoliciesTab() {
  const [holdDays, setHoldDays] = useState('');
  const [minimumEtb, setMinimumEtb] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient.get(payoutPolicyUrl)
      .then(response => {
        if (!active) return;
        const policy = response.data.data as {payout_hold_days: number; minimum_payout_cents: number};
        setHoldDays(String(policy.payout_hold_days));
        setMinimumEtb((policy.minimum_payout_cents / 100).toFixed(2));
      })
      .catch(reason => { if (active) setError(getApiErrorMessage(reason)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const save = async () => {
    const days = Number(holdDays);
    const cents = Math.round(Number(minimumEtb) * 100);
    if (!Number.isInteger(days) || days < 0 || days > 30 ||
        !Number.isFinite(cents) || cents < 100 || cents > 100000000) {
      setError('Enter a hold between 0 and 30 days and a minimum of at least 1.00 ETB.');
      return;
    }

    setSaving(true);
    setSaved(false);
    setError(undefined);
    try {
      const response = await apiClient.put(payoutPolicyUrl, {
        payout_hold_days: days,
        minimum_payout_cents: cents,
      });
      const policy = response.data.data as {payout_hold_days: number; minimum_payout_cents: number};
      setHoldDays(String(policy.payout_hold_days));
      setMinimumEtb((policy.minimum_payout_cents / 100).toFixed(2));
      setSaved(true);
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card.Root>
      <Card.Header>
        <Card.Title><Trans message="Marketplace commission & settlement policy" /></Card.Title>
        <Card.Description>
          <Trans message="Configure when verified earnings become withdrawable and the minimum payout request." />
        </Card.Description>
      </Card.Header>
      <Card.Content className="space-y-5">
        {loading ? <TabLoadingSpinner /> : (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <label htmlFor="payout-hold-days" className="text-sm font-medium">
                  <Trans message="Earnings hold (days)" />
                </label>
                <input id="payout-hold-days" type="number" min="0" max="30" step="1"
                  value={holdDays} onChange={event => { setHoldDays(event.target.value); setSaved(false); }}
                  className="h-9 w-full rounded-input border border-input bg-background px-3 text-sm transition-colors hover:border-foreground/20 focus-visible:border-transparent focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring" />
                <p className="text-xs text-muted-foreground">
                  <Trans message="0 means verified sales are released immediately. Existing held sales follow the updated policy during reconciliation." />
                </p>
              </div>
              <div className="space-y-2">
                <label htmlFor="minimum-withdrawal-etb" className="text-sm font-medium">
                  <Trans message="Minimum withdrawal (ETB)" />
                </label>
                <input id="minimum-withdrawal-etb" type="number" min="1" max="1000000" step="0.01"
                  value={minimumEtb} onChange={event => { setMinimumEtb(event.target.value); setSaved(false); }}
                  className="h-9 w-full rounded-input border border-input bg-background px-3 text-sm transition-colors hover:border-foreground/20 focus-visible:border-transparent focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-ring" />
                <p className="text-xs text-muted-foreground">
                  <Trans message="The selected payout provider can require a higher minimum." />
                </p>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium"><Trans message="Collection model" /></p>
                <p className="font-semibold"><Trans message="Platform Chapa" /></p>
                <p className="text-xs text-muted-foreground">
                  <Trans message="Only verified platform-collected sales fund withdrawals. Admin approval is still required." />
                </p>
              </div>
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            {saved && <p role="status" className="text-sm text-positive"><Trans message="Payout policy saved." /></p>}
            <div className="flex justify-end">
              <Button color="primary" disabled={saving} onClick={() => void save()}>
                {saving ? <Trans message="Saving…" /> : <Trans message="Save payout policy" />}
              </Button>
            </div>
          </>
        )}
      </Card.Content>
    </Card.Root>
  );
}

function ReconciliationAuditTab() {
  const [data, setData] = useState<ReconciliationData>();
  const [loading, setLoading] = useState(true);
  const [reconciling, setReconciling] = useState(false);
  const [dryRun, setDryRun] = useState(false);
  const [report, setReport] = useState<string>();
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(financialSummaryUrl);
      setData(res.data.data);
    } catch {
      setError('Unable to load reconciliation summary.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReconcile = async () => {
    setReconciling(true);
    setReport(undefined);
    setError(undefined);
    try {
      const res = await apiClient.post(reconcileUrl, {dry_run: dryRun});
      const d = res.data.data;
      setReport(
        `Reconciliation complete (${d.dry_run ? 'Dry Run' : 'Applied'}): ${d.matured_orders_count} matured orders, ${d.reconciled_payments_count} payments, ${d.reconciled_payouts_count} payouts processed.`
      );
      await load();
    } catch (e: unknown) {
      setError(getApiErrorMessage(e));
    } finally {
      setReconciling(false);
    }
  };

  if (loading) return <TabLoadingSpinner />;

  const audit = data?.ledger_audit;
  const pending = data?.pending_action_counts;

  return (
    <Card.Root>
      <Card.Header>
        <div className="flex items-center justify-between">
          <div>
            <Card.Title><Trans message="Double-entry ledger integrity audit" /></Card.Title>
            <Card.Description>
              <Trans message="Verifies debit/credit balance, creator liabilities, and platform clearing accounts." />
            </Card.Description>
          </div>
          <Badge variant={audit?.is_balanced ? 'positive' : 'destructive'}>
            {audit?.is_balanced ? <Trans message="Balanced (Debits = Credits)" /> : <Trans message="Imbalanced" />}
          </Badge>
        </div>
      </Card.Header>
      <Card.Content className="space-y-6">
        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-input border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            <CircleAlertIcon className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {report && (
          <div role="status" className="flex items-center gap-2 rounded-input border border-positive/40 bg-positive/5 p-3 text-sm text-positive">
            <CheckCircle2Icon className="size-4 shrink-0" />
            <span>{report}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-input border p-3">
            <p className="text-xs text-muted-foreground"><Trans message="Platform clearing" /></p>
            <p className="text-lg font-semibold tabular-nums">{formatMoney(audit?.clearing_balance_cents ?? 0, 'ETB')}</p>
          </div>
          <div className="rounded-input border p-3">
            <p className="text-xs text-muted-foreground"><Trans message="Creator liabilities" /></p>
            <p className="text-lg font-semibold tabular-nums">{formatMoney(audit?.total_creator_liabilities_cents ?? 0, 'ETB')}</p>
          </div>
          <div className="rounded-input border p-3">
            <p className="text-xs text-muted-foreground"><Trans message="Platform commission" /></p>
            <p className="text-lg font-semibold tabular-nums">{formatMoney(audit?.platform_commission_cents ?? 0, 'ETB')}</p>
          </div>
          <div className="rounded-input border p-3">
            <p className="text-xs text-muted-foreground"><Trans message="Total disbursed" /></p>
            <p className="text-lg font-semibold tabular-nums">{formatMoney(audit?.total_disbursed_cents ?? 0, 'ETB')}</p>
          </div>
        </div>

        <div className="rounded-input border p-4 space-y-3">
          <p className="font-semibold text-sm"><Trans message="Actionable items" /></p>
          <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <span className="text-muted-foreground"><Trans message="Matured escrow:" /> </span>
              <span className="font-bold">{pending?.matured_escrow_orders ?? 0}</span>
            </div>
            <div>
              <span className="text-muted-foreground"><Trans message="Stale payments:" /> </span>
              <span className="font-bold">{pending?.stale_payment_attempts ?? 0}</span>
            </div>
            <div>
              <span className="text-muted-foreground"><Trans message="Stale payouts:" /> </span>
              <span className="font-bold">{pending?.stale_payout_intents ?? 0}</span>
            </div>
            <div>
              <span className="text-muted-foreground"><Trans message="Deficit creators:" /> </span>
              <span className="font-bold">{pending?.deficit_creators ?? 0}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-input border bg-muted/20 p-4">
          <div className="flex items-center gap-3">
            <Switch checked={dryRun} onCheckedChange={setDryRun} />
            <span className="text-sm"><Trans message="Dry run mode (preview without applying mutations)" /></span>
          </div>
          <Button color="primary" disabled={reconciling} onClick={() => void handleReconcile()}>
            <PlayIcon />
            {reconciling ? <Trans message="Reconciling..." /> : <Trans message="Run reconciliation" />}
          </Button>
        </div>
      </Card.Content>
    </Card.Root>
  );
}

function TabLoadingSpinner() {
  return (
    <div className="flex h-48 items-center justify-center">
      <Spinner className="size-6" />
    </div>
  );
}

export {
  ChapaPlatformGatewayTab,
  CommissionPoliciesTab,
  PayoutMethodsTab,
  ReconciliationAuditTab,
};
