import {apiClient} from '@common/http/query-client';
import {getApiErrorMessage} from '@common/http/errors/parsed-api-error';
import {PaginatedResource} from '@common/http/backend-response/pagination-response';
import {StaticPageTitle} from '@common/seo/static-page-title';
import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Empty} from '@shadcn/empty/empty';
import {Input} from '@shadcn/forms/input/input';
import {Select} from '@shadcn/forms/select/select';
import {Popover} from '@shadcn/popover/popover';
import {Skeleton} from '@shadcn/skeleton/skeleton';
import {Table} from '@shadcn/table/table';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {BackendPagination} from '@shadcn/table/utils/table-pagination';
import {FormattedCurrency} from '@ui/i18n/formatted-currency';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {Trans} from '@ui/i18n/trans';
import {useTrans} from '@ui/i18n/use-trans';
import {Link} from 'react-router';
import {
  BanIcon,
  CheckCircleIcon,
  CircleAlertIcon,
  CircleHelpIcon,
  Clock3Icon,
  EyeIcon,
  HandCoinsIcon,
  LandmarkIcon,
  RefreshCwIcon,
  SearchIcon,
  SmartphoneIcon,
  TriangleAlertIcon,
  XIcon,
  type LucideIcon,
} from 'lucide-react';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {formatPayoutDate, payoutActivityLabel, type SettlementAmounts} from './payout-presentation';

export type Summary = {
  gross_sales_cents: number;
  creator_earnings_cents: number;
  available_for_payout_cents: number;
  held_earnings_cents: number;
  reserved_payout_cents: number;
  paid_out_cents: number;
  lifetime_earnings_cents: number;
  balance_reconciliation_required?: boolean;
  minimum_withdrawal_cents?: number;
  payout_hold_days?: number;
  currency: string;
};

export type PayoutStatus =
  | 'requested'
  | 'processing'
  | 'provider_pending'
  | 'paid'
  | 'rejected'
  | 'cancelled';

export type PayoutActivity = {
  id: number | string;
  action: string;
  note?: string | null;
  created_at: string;
  actor?: {name: string} | null;
};

export type Payout = {
  id: number;
  amount_cents: number;
  currency: string;
  status: PayoutStatus;
  provider_status?: string | null;
  account_holder_snapshot?: string | null;
  bank_code_snapshot?: string | null;
  masked_destination?: string | null;
  payout_method_label?: string | null;
  withdrawal_method_name?: string | null;
  created_at: string;
  paid_at?: string | null;
  rejection_reason?: string | null;
  activities?: PayoutActivity[];
  settlement_amounts?: SettlementAmounts | null;
  latest_payout_intent?: {
    status: string;
    provider_status?: string | null;
  } | null;
};

export type PayoutDestination = {
  id: number;
  type: string;
  bank_code?: string | null;
  bank_enabled: boolean;
  bank_name?: string | null;
  account_holder: string;
  destination: string;
  account_number_last_four?: string | null;
  display_label: string;
  is_active: boolean;
  is_default: boolean;
  status?: string;
  approved_at?: string | null;
  withdrawal_method?: {
    code: string;
    is_active: boolean;
    minimum_amount_cents?: number | null;
    maximum_amount_cents?: number | null;
  } | null;
};

const isApprovedDestination = (destination: PayoutDestination): boolean =>
  destination.is_active && destination.status === 'active' && !!destination.approved_at;

type BankAvailability = {state: 'checking'} | {state: 'unknown'} | {state: 'verified'; codes: string[]};

function destinationAvailability(destination: PayoutDestination, availability: BankAvailability): string {
  if (destination.withdrawal_method?.is_active !== true || destination.bank_enabled !== true) return 'Disabled';
  if (availability.state === 'checking') return 'Checking availability';
  if (availability.state === 'unknown') return 'Availability unknown';
  return availability.codes.includes(destination.bank_code ?? '') ? 'Available' : 'Temporarily unavailable';
}

const statusLabels: Record<PayoutStatus, string> = {
  requested: 'Requested',
  processing: 'Processing Settlement',
  provider_pending: 'Processing Settlement',
  paid: 'Paid',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export function Component() {
  const [summary, setSummary] = useState<Summary>();
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [payoutsPagination, setPayoutsPagination] = useState<PaginatedResource>();
  const [destinations, setDestinations] = useState<PayoutDestination[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [page, setPage] = useState(1);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [detailsPayout, setDetailsPayout] = useState<Payout | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(undefined);
    try {
      const [salesRes, payoutsRes, destsRes] = await Promise.all([
        apiClient.get('/api/v1/items/sales'),
        apiClient.get(`/api/v1/items/payout-requests?page=${page}`),
        apiClient.get('/api/v1/items/payout-methods'),
      ]);
      setSummary(salesRes.data.summary);
      setPayouts(payoutsRes.data.data ?? []);
      setPayoutsPagination(payoutsRes.data);
      setDestinations(destsRes.data.data ?? []);
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const currency = summary?.currency ?? 'ETB';
  const available = summary?.available_for_payout_cents ?? 0;
  const minimumWithdrawalCents = summary?.minimum_withdrawal_cents ?? 100;

  const handleCancel = async (payout: Payout) => {
    setError(undefined);
    try {
      await apiClient.post(`/api/v1/items/payout-requests/${payout.id}/cancel`);
      setDetailsPayout(null);
      await loadData();
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    }
  };

  return (
    <DashboardLayout.MainSection>
      <StaticPageTitle>
        <Trans message="Withdrawals" />
      </StaticPageTitle>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle render={<h1 />}>
          <Trans message="Withdrawals" />
          <WithdrawalsInfoTrigger />
        </DashboardLayout.SectionTitle>
        <Button
          variant="outline"
          className="size-10 shrink-0 px-0 sm:h-9 sm:w-auto sm:px-3"
          disabled={loading}
          onClick={() => void loadData()}
        >
          <RefreshCwIcon aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">
            <Trans message="Refresh" />
          </span>
        </Button>
        <Button
          className="size-10 shrink-0 px-0 sm:h-9 sm:w-auto sm:px-3"
          disabled={loading || !summary}
          onClick={() => setWithdrawOpen(true)}
        >
          <HandCoinsIcon aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">
            <Trans message="Request withdrawal" />
          </span>
        </Button>
      </DashboardLayout.SectionHeader>
      <DashboardLayout.SectionContent className="overflow-y-auto">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 py-4">
          {error && <WithdrawalsAlert message={error} onRetry={() => void loadData()} />}
          <WithdrawalBalances summary={summary} available={available} currency={currency} loading={loading} />
          <WithdrawalHistoryTable
            payouts={payouts}
            loading={loading}
            pagination={payoutsPagination}
            onPageChange={setPage}
            onViewDetails={setDetailsPayout}
          />
        </div>
      </DashboardLayout.SectionContent>
      <RequestWithdrawalModal
        open={withdrawOpen}
        onOpenChange={setWithdrawOpen}
        reconciliationRequired={summary?.balance_reconciliation_required ?? false}
        available={available}
        held={summary?.held_earnings_cents ?? 0}
        currency={currency}
        minimumWithdrawalCents={minimumWithdrawalCents}
        destinations={destinations}
        onSuccess={async () => {
          setWithdrawOpen(false);
          await loadData();
        }}
      />
      <WithdrawalDetailsDialog
        payout={detailsPayout}
        onClose={() => setDetailsPayout(null)}
        onCancel={handleCancel}
      />
    </DashboardLayout.MainSection>
  );
}

function WithdrawalsInfoTrigger() {
  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          <button
            type="button"
            aria-label="How Linket withdrawals work"
            className="text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2"
          />
        }
      >
        <CircleHelpIcon className="size-4" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="max-w-xs text-xs">
          <p className="font-semibold">
            <Trans message="Marketplace Withdrawals" />
          </p>
          <p className="mt-1 text-muted-foreground">
            <Trans message="Buyers pay directly to Linket. Once sales clear the hold period, proceeds become available for withdrawal to your saved bank or mobile wallet." />
          </p>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function WithdrawalsAlert({message, onRetry}: {message: string; onRetry: () => void}) {
  return (
    <div
      role="alert"
      aria-live="polite"
      className="flex items-center gap-3 rounded-card border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive"
    >
      <CircleAlertIcon className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">{message}</span>
      <Button size="sm" variant="outline" color="danger" onClick={onRetry}>
        <Trans message="Retry" />
      </Button>
    </div>
  );
}

function WithdrawalBalances({
  summary,
  available,
  currency,
  loading,
}: {
  summary?: Summary;
  available: number;
  currency: string;
  loading: boolean;
}) {
  return (
    <Card className="rounded-card-sm py-0">
      <dl className="grid grid-cols-2 gap-px bg-border/60 lg:grid-cols-4" aria-busy={loading}>
        <WithdrawalBalance
          label={<Trans message="Available balance" />}
          valueInCents={available}
          currency={currency}
          loading={loading}
        />
        <WithdrawalBalance
          label={<Trans message="Held earnings" />}
          valueInCents={summary?.held_earnings_cents}
          currency={currency}
          loading={loading}
        />
        <WithdrawalBalance
          label={<Trans message="Pending withdrawals" />}
          valueInCents={summary?.reserved_payout_cents}
          currency={currency}
          loading={loading}
        />
        <WithdrawalBalance
          label={<Trans message="Paid out" />}
          valueInCents={summary?.paid_out_cents}
          currency={currency}
          loading={loading}
        />
      </dl>
    </Card>
  );
}

function WithdrawalBalance({
  label,
  valueInCents = 0,
  currency,
  loading,
}: {
  label: React.ReactNode;
  valueInCents?: number;
  currency: string;
  loading: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1 bg-card px-4 py-3">
      <dt className="text-xs leading-5 text-muted-foreground sm:text-sm">{label}</dt>
      <dd className="text-base font-semibold tabular-nums [overflow-wrap:anywhere] sm:text-xl">
        {loading ? (
          <Skeleton className="h-5 w-20 max-w-full" />
        ) : (
          <FormattedCurrency value={valueInCents / 100} currency={currency} />
        )}
      </dd>
    </div>
  );
}

const WALLET_CODES = new Set(['telebirr', 'cbebirr', 'mpesa', 'yaya']);

function isWalletDestination(payout: Payout): boolean {
  const code = payout.bank_code_snapshot?.toLowerCase();
  if (code && WALLET_CODES.has(code)) {
    return true;
  }
  const label = (payout.payout_method_label || payout.withdrawal_method_name || '').toLowerCase();
  return label.includes('telebirr') || label.includes('mpesa') || label.includes('cbebirr') || label.includes('yaya');
}

function DestinationMark({payout}: {payout: Payout}) {
  const Icon = isWalletDestination(payout) ? SmartphoneIcon : LandmarkIcon;
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-card-sm bg-muted text-muted-foreground">
      <Icon className="size-4" aria-hidden="true" />
    </span>
  );
}

function WithdrawalStatusFilterOptions() {
  return [
    {value: 'all', label: <Trans message="All statuses" />},
    {value: 'requested', label: <Trans message="Requested" />},
    {value: 'processing', label: <Trans message="Processing Settlement" />},
    {value: 'paid', label: <Trans message="Paid" />},
    {value: 'rejected', label: <Trans message="Rejected" />},
    {value: 'cancelled', label: <Trans message="Cancelled" />},
  ] as const;
}

function WithdrawalHistoryTable({
  payouts,
  loading,
  pagination,
  onPageChange,
  onViewDetails,
}: {
  payouts: Payout[];
  loading: boolean;
  pagination?: PaginatedResource;
  onPageChange: (page: number) => void;
  onViewDetails: (payout: Payout) => void;
}) {
  const {trans} = useTrans();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const statusOptions = useMemo(() => WithdrawalStatusFilterOptions(), []);

  const filteredPayouts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return payouts.filter(payout => {
      if (statusFilter !== 'all') {
        if (statusFilter === 'processing') {
          if (payout.status !== 'processing' && payout.status !== 'provider_pending') {
            return false;
          }
        } else if (payout.status !== statusFilter) {
          return false;
        }
      }
      if (!query) return true;
      const haystack = [
        `#${payout.id}`,
        String(payout.id),
        payout.payout_method_label,
        payout.withdrawal_method_name,
        payout.masked_destination,
        payout.account_holder_snapshot,
        payout.bank_code_snapshot,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [payouts, search, statusFilter]);

  const isFiltered = search.trim() !== '' || statusFilter !== 'all';

  return (
    <Card size="sm" className="min-w-0 gap-4 rounded-card-sm">
      <Card.Header>
        <Card.Title>
          <Trans message="Withdrawal history" />
        </Card.Title>
      </Card.Header>
      <Card.Content className="flex min-w-0 flex-col gap-4">
        {(payouts.length > 0 || isFiltered) && (
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <div className="relative min-w-32 flex-1 sm:w-64 sm:flex-none">
              <SearchIcon
                aria-hidden="true"
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                bindToHookForm={false}
                className="h-9 ps-9"
                aria-label={trans({message: 'Search withdrawals'})}
                placeholder={trans({message: 'Search this page'})}
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
            </div>
            <Select.Root
              value={statusFilter}
              onValueChange={value => setStatusFilter(String(value ?? 'all'))}
            >
              <Select.Trigger
                aria-label={trans({message: 'Withdrawal status'})}
                className="h-9 min-w-28 flex-1 sm:w-44 sm:flex-none"
              >
                <Select.Value placeholder={<Trans message="All statuses" />} className="min-w-0">
                  {statusOptions.find(option => option.value === statusFilter)?.label}
                </Select.Value>
              </Select.Trigger>
              <Select.Content>
                <Select.Group>
                  {statusOptions.map(option => (
                    <Select.Item key={option.value} value={option.value}>
                      {option.label}
                    </Select.Item>
                  ))}
                </Select.Group>
              </Select.Content>
            </Select.Root>
            {isFiltered && (
              <Button
                variant="ghost"
                size="icon"
                color="default"
                aria-label={trans({message: 'Clear filters'})}
                title={trans({message: 'Clear filters'})}
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
                }}
              >
                <XIcon aria-hidden="true" />
              </Button>
            )}
          </div>
        )}

        {loading ? (
          <WithdrawalTableLoading />
        ) : filteredPayouts.length === 0 ? (
          <Empty.Root className="rounded-none px-3 py-6" role="status">
            <Empty.Header>
              <Empty.Title className="text-sm">
                {payouts.length === 0 ? (
                  <Trans message="No withdrawals yet" />
                ) : (
                  <Trans message="No withdrawals on this page match your filters" />
                )}
              </Empty.Title>
            </Empty.Header>
          </Empty.Root>
        ) : (
          <div
            role="region"
            aria-label={trans({message: 'Scrollable withdrawal history table'})}
            tabIndex={0}
            className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-card-sm border border-border focus-visible:outline-2 focus-visible:outline-foreground"
          >
            <Table.Root
              aria-label={trans({message: 'Withdrawal history'})}
              className="w-full border-separate border-spacing-0 text-sm [&_th]:border-b [&_th]:border-border [&_td]:border-b [&_td]:border-border/60 [&_tbody_tr:last-child_td]:border-b-0"
            >
              <Table.Header>
                <Table.Row className="bg-muted/30 hover:bg-muted/30">
                  <Table.Head className="h-10 min-w-64 px-3 text-xs font-medium text-muted-foreground">
                    <Trans message="Destination" />
                  </Table.Head>
                  <Table.Head className="h-10 min-w-28 px-3 text-end text-xs font-medium text-muted-foreground">
                    <Trans message="Amount" />
                  </Table.Head>
                  <Table.Head className="h-10 min-w-32 px-3 text-xs font-medium text-muted-foreground">
                    <Trans message="Date" />
                  </Table.Head>
                  <Table.Head className="h-10 min-w-36 px-3 text-xs font-medium text-muted-foreground">
                    <Trans message="Status" />
                  </Table.Head>
                  <Table.Head className="sticky end-0 z-10 h-10 w-12 bg-card px-2 text-end text-xs font-medium text-muted-foreground">
                    <span className="sr-only">
                      <Trans message="Actions" />
                    </span>
                  </Table.Head>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {filteredPayouts.map(p => (
                  <Table.Row key={p.id} className="group hover:bg-muted/40">
                    <Table.Cell className="min-w-64 px-3 py-2.5 whitespace-normal">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <DestinationMark payout={p} />
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-medium text-foreground">
                              {p.payout_method_label || p.withdrawal_method_name || p.masked_destination || '—'}
                            </span>
                          </div>
                          <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                            <span className="font-mono tabular-nums">#{p.id}</span>
                          </div>
                        </div>
                      </div>
                    </Table.Cell>
                    <Table.Cell className="min-w-28 px-3 py-2.5 text-end font-medium tabular-nums whitespace-nowrap">
                      <FormattedCurrency value={p.amount_cents / 100} currency={p.currency} />
                    </Table.Cell>
                    <Table.Cell className="min-w-32 px-3 py-2.5 whitespace-nowrap">
                      <span className="block text-sm text-muted-foreground">
                        <FormattedDate preset="short" date={p.created_at} />
                      </span>
                    </Table.Cell>
                    <Table.Cell className="min-w-36 px-3 py-2.5 whitespace-nowrap">
                      <PayoutStatusBadge
                        status={p.status}
                        providerStatus={p.provider_status ?? p.latest_payout_intent?.provider_status}
                      />
                    </Table.Cell>
                    <Table.Cell className="sticky end-0 z-10 w-12 bg-card p-0 text-end">
                      <div className="flex h-full w-full items-center justify-end px-2 py-1.5 transition-colors group-hover:bg-muted/40">
                        <ViewWithdrawalButton
                          label={trans({message: 'View details'})}
                          onClick={() => onViewDetails(p)}
                        />
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Root>
          </div>
        )}
      </Card.Content>
      {pagination && (pagination.links?.next != null || pagination.links?.prev != null) && (
        <Card.Footer className="min-w-0 justify-end border-t pt-3">
          <BackendPagination response={pagination} onPageChange={onPageChange} />
        </Card.Footer>
      )}
    </Card>
  );
}

function ViewWithdrawalButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Tooltip.Provider>
      <Tooltip.Root>
        <Tooltip.Trigger
          render={
            <Button
              variant="ghost"
              color="default"
              size="icon"
              aria-label={label}
              onClick={onClick}
            >
              <EyeIcon />
            </Button>
          }
        />
        <Tooltip.Content>
          <Trans message="View details" />
        </Tooltip.Content>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

function WithdrawalTableLoading() {
  return (
    <div
      className="divide-y divide-border/70 rounded-card-sm border border-border"
      aria-busy="true"
    >
      {Array.from({length: 5}, (_, index) => (
        <div
          key={index}
          className="grid grid-cols-[1fr_auto] items-center gap-4 px-3.5 py-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <Skeleton className="size-9 shrink-0 rounded-card-sm" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-3 w-28" />
            </div>
          </div>
          <Skeleton className="hidden h-4 w-20 justify-self-end md:block" />
          <Skeleton className="hidden h-4 w-24 md:block" />
          <Skeleton className="hidden h-5 w-20 rounded-full md:block" />
          <Skeleton className="size-8 rounded-card-sm" />
        </div>
      ))}
    </div>
  );
}

function PayoutStatusBadge({
  status,
  providerStatus,
}: {
  status: PayoutStatus;
  providerStatus?: string | null;
}) {
  const normProvider = providerStatus?.toLowerCase();

  if (status === 'processing' || status === 'provider_pending') {
    if (normProvider === 'processing') {
      return (
        <Badge variant="warning">
          <RefreshCwIcon className="motion-safe:animate-spin" aria-hidden="true" />
          <Trans message="In progress" />
        </Badge>
      );
    }
    if (normProvider === 'pending') {
      return (
        <Badge variant="outline">
          <Clock3Icon aria-hidden="true" />
          <Trans message="Queued with provider" />
        </Badge>
      );
    }
    return (
      <Badge variant="warning">
        <RefreshCwIcon className="motion-safe:animate-spin" aria-hidden="true" />
        <Trans message="Processing Settlement" />
      </Badge>
    );
  }

  const config: Record<PayoutStatus, {variant: 'outline' | 'warning' | 'positive' | 'destructive'; Icon: LucideIcon}> = {
    requested: {variant: 'outline', Icon: Clock3Icon},
    processing: {variant: 'warning', Icon: RefreshCwIcon},
    provider_pending: {variant: 'warning', Icon: RefreshCwIcon},
    paid: {variant: 'positive', Icon: CheckCircleIcon},
    rejected: {variant: 'destructive', Icon: TriangleAlertIcon},
    cancelled: {variant: 'destructive', Icon: BanIcon},
  };
  const {variant, Icon} = config[status] ?? {variant: 'outline', Icon: Clock3Icon};
  return (
    <Badge variant={variant}>
      <Icon aria-hidden="true" />
      <Trans message={statusLabels[status] ?? status} />
    </Badge>
  );
}

function RequestWithdrawalModal({
  open,
  onOpenChange,
  reconciliationRequired,
  available,
  held,
  currency,
  destinations,
  onSuccess,
  minimumWithdrawalCents,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reconciliationRequired: boolean;
  available: number;
  held: number;
  currency: string;
  destinations: PayoutDestination[];
  onSuccess: () => Promise<void>;
  minimumWithdrawalCents: number;
}) {
  const {trans} = useTrans();
  const approvedDestinations = destinations.filter(isApprovedDestination);
  const enabledDestinations = approvedDestinations.filter(d => d.bank_enabled && d.withdrawal_method?.is_active);
  const defaultDest = enabledDestinations.find(d => d.is_default) ?? enabledDestinations[0];
  const [availability, setAvailability] = useState<BankAvailability>({state: 'checking'});
  const [availabilityRetry, setAvailabilityRetry] = useState(0);

  // Fetch independently of the balance and history, and recheck on every open.
  // A failed provider read is not equivalent to a verified empty bank list.
  useEffect(() => {
    if (!open) {
      setAvailability({state: 'checking'});
      return;
    }
    let current = true;
    setAvailability({state: 'checking'});
    void apiClient.get('/api/v1/items/payout-banks').then(response => {
      const banks: unknown = response.data?.data;
      if (!Array.isArray(banks) || banks.some(bank => !bank || typeof bank.code !== 'string')) {
        throw new Error('Invalid payout bank catalog');
      }
      if (current) setAvailability({state: 'verified', codes: banks.map(bank => bank.code)});
    }).catch(() => {
      if (current) setAvailability({state: 'unknown'});
    });
    return () => { current = false; };
  }, [open, availabilityRetry]);
  const [selectedDestId, setSelectedDestId] = useState<number | null>(null);
  const [amountStr, setAmountStr] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();

  useEffect(() => {
    if (open) {
      setSelectedDestId(defaultDest?.id ?? null);
      const limit = defaultDest?.withdrawal_method?.maximum_amount_cents;
      setAmountStr((Math.min(available, limit || available) / 100).toFixed(2));
      setSubmitError(undefined);
    }
  }, [open, defaultDest, available]);

  const activeDestinations = approvedDestinations;
  const selectedDest = approvedDestinations.find(d => d.id === selectedDestId);
  const methodMinCents = selectedDest?.withdrawal_method?.minimum_amount_cents ?? 0;
  const methodMaxCents = selectedDest?.withdrawal_method?.maximum_amount_cents;
  const minimumCents = Math.max(100, minimumWithdrawalCents, methodMinCents);
  const maximumCents = Math.min(available, methodMaxCents || available);
  const amountCents = Math.round((parseFloat(amountStr) || 0) * 100);
  const selectedAvailable = !!selectedDest && destinationAvailability(selectedDest, availability) === 'Available';
  const isValidAmount = selectedAvailable && amountCents >= minimumCents &&
    amountCents <= maximumCents;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDestId || !isValidAmount) return;

    setSubmitting(true);
    setSubmitError(undefined);
    try {
      await apiClient.post('/api/v1/items/payout-requests', {
        amount_cents: amountCents,
        payout_method_id: selectedDestId,
      });
      await onSuccess();
    } catch (reason) {
      setSubmitError(getApiErrorMessage(reason));
      // Recheck if the catalog changed between selection and submission.
      setAvailability({state: 'checking'});
      setAvailabilityRetry(value => value + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={next => { if (!submitting) onOpenChange(next); }}>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content showCloseButton={!submitting} className="sm:max-w-md">
          <Dialog.Header>
            <Dialog.Title>
              <HandCoinsIcon />
              <Trans message="Request withdrawal" />
            </Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            {reconciliationRequired && (
              <p className="mb-3 text-sm text-muted-foreground">
                <Trans message="Some earnings are still being verified. You can withdraw only your available balance." />
              </p>
            )}
            {activeDestinations.length === 0 ? (
              <div className="flex flex-col gap-3 rounded-card border border-border bg-muted p-4 text-sm">
                <p className="font-semibold text-foreground">
                  <Trans message="No approved payout account" />
                </p>
                <p className="text-muted-foreground">
                  {destinations.length > 0 ? (
                    <Trans message="Your payout account must be approved by an administrator and its provider enabled." />
                  ) : (
                    <Trans message="Add a bank or mobile wallet and wait for approval before withdrawing." />
                  )}
                </p>
                <Button
                  variant="default"
                  size="sm"
                  nativeButton={false}
                  render={<Link to="/account-settings/receiving-accounts" />}
                >
                  <Trans message="Configure payout accounts" />
                </Button>
              </div>
            ) : available <= 0 ? (
              <div role="status" className="space-y-3 rounded-card-sm border border-border p-4 text-sm">
                <p className="font-semibold"><Trans message="No withdrawable balance" /></p>
                <p className="text-muted-foreground">
                  {held > 0 ? (
                    <Trans message="Held earnings become available after the payout hold and reconciliation." />
                  ) : (
                    <Trans message="Only cleared earnings can be withdrawn." />
                  )}
                </p>
                <Button variant="outline" size="sm" nativeButton={false} render={<Link to="/dashboard/orders" />}>
                  <Trans message="Review Orders & Sales" />
                </Button>
              </div>
            ) : (
              <form id="withdrawal-request-form" onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="rounded-input border bg-muted/40 p-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground"><Trans message="Available balance" /></span>
                    <span className="font-semibold">
                      <FormattedCurrency value={available / 100} currency={currency} />
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="withdraw-destination" className="text-xs font-medium text-muted-foreground">
                    <Trans message="Destination account" />
                  </label>
                  <Select.Root
                    value={selectedDestId == null ? '' : String(selectedDestId)}
                    onValueChange={value => setSelectedDestId(value ? Number(value) : null)}
                    disabled={submitting}
                  >
                    <Select.Trigger
                      id="withdraw-destination"
                      aria-label={trans({message: 'Destination account'})}
                      className="h-10 w-full min-w-0"
                    >
                      <Select.Value placeholder={<Trans message="Select payout account" />}>
                        {selectedDest?.display_label}
                        {selectedDest?.is_default && <> · <Trans message="Default" /></>}
                      </Select.Value>
                    </Select.Trigger>
                    <Select.Content align="start" className="max-h-[min(17rem,42dvh)] min-w-[var(--anchor-width)]">
                      <Select.Group>
                        {activeDestinations.map(d => (
                          <Select.Item key={d.id} value={String(d.id)} className="min-h-10" disabled={destinationAvailability(d, availability) !== 'Available'}>
                            <span className="min-w-0 whitespace-normal">{d.display_label}</span>
                            {d.is_default && <span className="ms-1 text-xs text-muted-foreground"><Trans message="Default" /></span>}
                            <span className="ms-auto text-xs text-muted-foreground"><Trans message={destinationAvailability(d, availability)} /></span>
                          </Select.Item>
                        ))}
                      </Select.Group>
                    </Select.Content>
                  </Select.Root>
                  <ul className="space-y-1 text-xs text-muted-foreground" aria-label={trans({message: 'Payout account availability'})}>
                    {activeDestinations.map(d => (
                      <li key={d.id} className="flex flex-wrap items-center justify-between gap-1">
                        <span className="break-words">{d.display_label}</span>
                        <Badge variant={destinationAvailability(d, availability) === 'Available' ? 'positive' : 'outline'}>
                          <Trans message={destinationAvailability(d, availability)} />
                        </Badge>
                      </li>
                    ))}
                  </ul>
                  {availability.state === 'checking' && <p role="status" className="text-xs text-muted-foreground"><Trans message="Checking Chapa payout availability…" /></p>}
                  {availability.state === 'unknown' && (
                    <p role="status" className="text-xs text-muted-foreground"><Trans message="Payout availability could not be verified. Please try again shortly." /></p>
                  )}
                  {availability.state === 'verified' && !activeDestinations.some(d => destinationAvailability(d, availability) === 'Available') && (
                    <p role="status" className="text-xs text-muted-foreground"><Trans message="None of your approved payout accounts are currently available. Please try again later." /></p>
                  )}
                  {availability.state !== 'checking' && (
                    <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={() => {
                      setAvailability({state: 'checking'});
                      setAvailabilityRetry(value => value + 1);
                    }}><Trans message="Refresh availability" /></Button>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-medium text-muted-foreground">
                    <label htmlFor="withdraw-amount"><Trans message="Withdrawal amount (ETB)" /></label>
                    <button
                      type="button"
                      className="text-primary hover:underline"
                      disabled={submitting}
                      onClick={() => setAmountStr((maximumCents / 100).toFixed(2))}
                    >
                      <Trans message="Max" />
                    </button>
                  </div>
                  <Input
                    bindToHookForm={false}
                    id="withdraw-amount"
                    type="number"
                    step="0.01"
                    min={minimumCents / 100}
                    max={maximumCents / 100}
                    className="h-10 w-full tabular-nums"
                    value={amountStr}
                    onChange={e => setAmountStr(e.target.value)}
                    disabled={submitting}
                    required
                  />
                  <p className="text-xs text-muted-foreground">
                    <Trans message="Minimum withdrawal" />: <FormattedCurrency value={minimumCents / 100} currency={currency} />
                  </p>
                </div>

                {maximumCents < minimumCents && (
                  <p role="status" className="text-xs text-muted-foreground">
                    <Trans message="The available balance is below the required minimum withdrawal." />
                  </p>
                )}

                {submitError && (
                  <p role="alert" className="text-xs text-destructive">{submitError}</p>
                )}
              </form>
            )}
          </Dialog.Body>
          <Dialog.Footer variant="muted">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              <Trans message="Cancel" />
            </Button>
            {activeDestinations.length > 0 && (
              <Button
                type="submit"
                form="withdrawal-request-form"
                disabled={submitting || !isValidAmount || !selectedDestId}
              >
                {submitting ? <Trans message="Submitting…" /> : <Trans message="Confirm withdrawal" />}
              </Button>
            )}
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function WithdrawalDetailsDialog({
  payout,
  onClose,
  onCancel,
}: {
  payout: Payout | null;
  onClose: () => void;
  onCancel: (payout: Payout) => Promise<void>;
}) {
  if (!payout) return null;

  return (
    <Dialog.Root open={!!payout} onOpenChange={open => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content className="sm:max-w-md">
          <Dialog.Header>
            <Dialog.Title>
              <Trans message="Withdrawal request details" />
            </Dialog.Title>
          </Dialog.Header>
          <Dialog.Body className="flex flex-col gap-4 text-sm">
            <div className="grid grid-cols-2 gap-2 rounded-input border bg-muted/30 p-3">
              <div>
                <span className="text-xs text-muted-foreground"><Trans message="Request ID" /></span>
                <p className="font-mono font-medium">#{payout.id}</p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground"><Trans message="Requested amount" /></span>
                <p className="font-semibold">
                  <FormattedCurrency value={payout.amount_cents / 100} currency={payout.currency} />
                </p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground"><Trans message="Status" /></span>
                <div className="mt-0.5">
                  <PayoutStatusBadge
                    status={payout.status}
                    providerStatus={payout.provider_status ?? payout.latest_payout_intent?.provider_status}
                  />
                </div>
              </div>
              <div>
                <span className="text-xs text-muted-foreground"><Trans message="Destination" /></span>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-medium">{payout.payout_method_label || payout.masked_destination || '—'}</p>
                  {payout.bank_code_snapshot && (
                    <span className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                      {payout.bank_code_snapshot}
                    </span>
                  )}
                </div>
                {payout.account_holder_snapshot && (
                  <p className="text-[11px] text-muted-foreground">{payout.account_holder_snapshot}</p>
                )}
              </div>
              <div>
                <span className="text-xs text-muted-foreground"><Trans message="Requested on" /></span>
                <p><FormattedDate preset="short" date={payout.created_at} /></p>
              </div>
              {payout.paid_at && (
                <div>
                  <span className="text-xs text-muted-foreground"><Trans message="Settled" /></span>
                  <p><FormattedDate preset="short" date={payout.paid_at} /></p>
                </div>
              )}
            </div>

            {payout.settlement_amounts && (
              <dl className="space-y-2 border-b pb-3">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground"><Trans message="Chapa processing fee" /></dt>
                  <dd><FormattedCurrency value={payout.settlement_amounts.charge_cents / 100} currency={payout.currency} /></dd>
                </div>
                <div className="flex justify-between gap-3 font-medium">
                  <dt><Trans message="Net amount paid" /></dt>
                  <dd><FormattedCurrency value={payout.settlement_amounts.net_amount_cents / 100} currency={payout.currency} /></dd>
                </div>
              </dl>
            )}

            {(payout.status === 'processing' || payout.status === 'provider_pending') && (
              <div className="rounded-input border bg-muted/20 p-3 text-xs text-muted-foreground">
                {(payout.provider_status ?? payout.latest_payout_intent?.provider_status) === 'processing' ? (
                  <Trans message="Your transfer has been dispatched to your beneficiary bank and is currently processing." />
                ) : payout.latest_payout_intent?.status === 'submitted' ? (
                  <Trans message="Transfer submission is not yet confirmed. Linket will verify its existing reference." />
                ) : payout.status === 'provider_pending' || payout.latest_payout_intent?.status === 'provider_pending' || payout.provider_status === 'pending' ? (
                  <Trans message="Your withdrawal has been approved and queued with our payout provider for settlement." />
                ) : (
                  <Trans message="Your withdrawal has been approved and is awaiting submission to Chapa." />
                )}
              </div>
            )}

            {payout.rejection_reason && (
              <div className="rounded-input border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                <span className="font-semibold"><Trans message="Rejection reason:" /></span> {payout.rejection_reason}
              </div>
            )}

            {payout.activities && payout.activities.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-semibold text-muted-foreground"><Trans message="Activity timeline" /></span>
                <div className="flex flex-col gap-2 border-l-2 border-muted pl-3">
                  {payout.activities.map(act => (
                    <div key={act.id} className="text-xs">
                      <p className="font-medium"><Trans message={payoutActivityLabel(act.action)} /></p>
                      {act.note && <p className="text-muted-foreground">{act.note}</p>}
                      <span className="text-[10px] text-muted-foreground">
                        {formatPayoutDate(act.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Dialog.Body>
          <Dialog.Footer className="flex flex-wrap justify-end gap-2">
            {payout.status === 'requested' && (
              <Button variant="outline" color="danger" onClick={() => void onCancel(payout)}>
                <Trans message="Cancel request" />
              </Button>
            )}
            <Button variant="outline" onClick={onClose}><Trans message="Close" /></Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
