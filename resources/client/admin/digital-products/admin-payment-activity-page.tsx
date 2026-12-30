import {DashboardLayout} from '@common/ui/dashboard/dashboard-layout';
import {apiClient} from '@common/http/query-client';
import {Alert} from '@shadcn/alert/alert';
import {Button} from '@shadcn/button/button';
import {Card} from '@shadcn/card/card';
import {Dialog} from '@shadcn/dialog/dialog';
import {Tooltip} from '@shadcn/tooltip/tooltip';
import {Trans} from '@ui/i18n/trans';
import {formatMoney as formatMoneyFromCents} from '@ui/i18n/format-money';
import {message} from '@ui/i18n/message';
import {toast} from '@ui/toast/toast';
import {
  ArrowLeftIcon,
  CalendarClockIcon,
  CircleAlertIcon,
  ExternalLinkIcon,
  InfoIcon,
  MailCheckIcon,
  RefreshCwIcon,
  SendIcon,
  WebhookIcon,
  WalletCardsIcon,
} from 'lucide-react';
import {
  ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {Link, useSearchParams} from 'react-router';
import {AdminPaymentDisputesPanel} from './admin-payment-disputes-panel';
import {
  formatDate,
  formatMoney,
  PaymentFilters,
  PaymentTotals,
  PaymentTransactions,
  StatusBadge,
  TransactionType,
  type Pagination,
  type Summary,
  type Transaction,
} from './admin-payment-transactions';

type PaymentHealth = {
  payments: {
    pending_count: number;
    failed_count: number;
    oldest_pending_at?: string | null;
  };
  queue: {
    status:
      | 'running'
      | 'inactive'
      | 'paused'
      | 'unavailable'
      | 'not_configured';
    failed_jobs_count: number;
    latest_failed_job?: {
      queue: string;
      job_class: string;
      failed_at: string;
      summary: string;
    } | null;
  };
  scheduler: {
    status: 'running' | 'inactive';
    last_heartbeat_at?: string | null;
    last_renewal_run_at?: string | null;
    last_renewal_exit_code?: number | null;
  };
  webhooks: {
    received_count_24h: number;
    failed_count_24h: number;
    latest?: {
      tx_ref?: string | null;
      signature_valid: boolean;
      status: 'rejected' | 'duplicate' | 'failed' | 'fulfilled';
      failure_reason?: string | null;
      received_at: string;
    } | null;
  };
};

export function Component() {
  const [params] = useSearchParams();
  const dispute = params.get('dispute') || undefined;
  const attempt = params.get('attempt');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<Summary>();
  const [health, setHealth] = useState<PaymentHealth>();
  const [status, setStatus] = useState('all');
  const [purpose, setPurpose] = useState('all');
  const [search, setSearch] = useState(() => params.get('search') ?? '');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<Pagination>();
  const request = useRef<AbortController | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [selected, setSelected] = useState<Transaction>();
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [refreshSequence, setRefreshSequence] = useState(0);

  const filters = useMemo(
    () => ({status, purpose, search: search.trim(), dateFrom, dateTo}),
    [purpose, search, status, dateFrom, dateTo],
  );

  const load = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setSummary(undefined);
    setError(undefined);

    const params = new URLSearchParams({page: String(page)});
    if (filters.status !== 'all') params.set('status', filters.status);
    if (filters.purpose !== 'all') params.set('purpose', filters.purpose);
    if (filters.search) params.set('search', filters.search);
    if (filters.dateFrom) params.set('date_from', filters.dateFrom);
    if (filters.dateTo) params.set('date_to', filters.dateTo);

    try {
      const [response, healthResponse] = await Promise.all([
        apiClient.get(
          `/api/v1/admin/payment-transactions?${params.toString()}`,
          {signal: controller.signal},
        ),
        apiClient.get<PaymentHealth>('/api/v1/admin/payment-health', {
          signal: controller.signal,
        }),
      ]);
      if (controller.signal.aborted) return;
      const payload = response.data;
      setPagination({
        current_page: payload.current_page,
        last_page: payload.last_page,
        total: payload.total,
      });
      setTransactions(payload.data ?? []);
      setSummary(payload.summary);
      setHealth(healthResponse.data);
    } catch (reason) {
      if (controller.signal.aborted) return;
      setTransactions([]);
      setPagination(undefined);
      setHealth(undefined);
      setError(
        reason instanceof Error
          ? reason.message
          : 'Unable to load payment activity.',
      );
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    setLoading(true);
    setSummary(undefined);
    const timeout = window.setTimeout(() => void load(), search ? 250 : 0);
    return () => {
      window.clearTimeout(timeout);
      request.current?.abort();
    };
  }, [load, search, refreshSequence]);

  const clearFilters = () => {
    setStatus('all');
    setPurpose('all');
    setSearch('');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const isFiltering =
    status !== 'all' || purpose !== 'all' || !!search || !!dateFrom || !!dateTo;

  const sendTestEmail = async () => {
    setSendingTestEmail(true);
    try {
      await apiClient.post('/api/v1/admin/payment-health/test-email');
      toast(
        message(
          'Test email queued. Check the outgoing email log after it is sent.',
        ),
      );
      setRefreshSequence(value => value + 1);
    } catch {
      setError(
        'Unable to queue a test email. Check your outgoing mail settings.',
      );
    } finally {
      setSendingTestEmail(false);
    }
  };

  return (
    <DashboardLayout.MainSection>
      <DashboardLayout.SectionHeader>
        <DashboardLayout.SidebarToggle />
        <DashboardLayout.SectionTitle>
          <Trans message="Payment activity" />
          <InfoTrigger />
        </DashboardLayout.SectionTitle>
      </DashboardLayout.SectionHeader>

      <DashboardLayout.SectionContent className="overflow-y-auto">
        <div className="mx-auto w-full max-w-7xl min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link to="/admin/items" />}
            >
              <ArrowLeftIcon />
              <Trans message="Items" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<Link to="/admin/items/delivery-history" />}
            >
              <MailCheckIcon />
              <Trans message="Delivery history" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void sendTestEmail()}
              disabled={sendingTestEmail}
            >
              <SendIcon />
              <Trans message="Send test email" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void load()}
              disabled={loading}
            >
              <RefreshCwIcon className={loading ? 'animate-spin' : undefined} />
              <Trans message="Refresh" />
            </Button>
          </div>

          {error && (
            <Alert.Root variant="destructive" fillStyle="subtleFill">
              <Alert.Description>{error}</Alert.Description>
            </Alert.Root>
          )}

          <PaymentTotals summary={summary} loading={loading} />

          {dispute && <AdminPaymentDisputesPanel disputeId={dispute} />}
          {attempt && /^[1-9][0-9]*$/.test(attempt) && (
            <PaymentAttemptPanel key={attempt} id={attempt} />
          )}

          <PaymentHealthPanel health={health} />

          <Card.Root size="sm" className="min-w-0 gap-3">
            <Card.Header className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <Card.Title>
                  <Trans message="Transactions" />
                </Card.Title>
              </div>
              {isFiltering && (
                <Button size="sm" variant="ghost" onClick={clearFilters}>
                  <Trans message="Clear filters" />
                </Button>
              )}
            </Card.Header>
            <Card.Content className="min-w-0 space-y-3">
              <PaymentFilters
                filters={{search, dateFrom, dateTo, status, purpose}}
                onChange={change => {
                  if (change.search !== undefined) setSearch(change.search);
                  if (change.dateFrom !== undefined)
                    setDateFrom(change.dateFrom);
                  if (change.dateTo !== undefined) setDateTo(change.dateTo);
                  if (change.status !== undefined) setStatus(change.status);
                  if (change.purpose !== undefined) setPurpose(change.purpose);
                  setPage(1);
                }}
              />

              <PaymentTransactions
                loading={loading}
                error={error}
                isFiltering={isFiltering}
                transactions={transactions}
                pagination={pagination}
                onPageChange={setPage}
                onSelect={setSelected}
              />
            </Card.Content>
          </Card.Root>
        </div>
      </DashboardLayout.SectionContent>

      <TransactionDetails
        transaction={selected}
        onClose={() => setSelected(undefined)}
      />
    </DashboardLayout.MainSection>
  );
}

type PaymentAttempt = {
  reference: string;
  status: string;
  amount_cents: number;
  currency: string;
};

function PaymentAttemptPanel({id}: {id: string}) {
  const [attempt, setAttempt] = useState<PaymentAttempt>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get<PaymentAttempt>(`/api/v1/admin/payment-attempts/${id}`, {
        signal: controller.signal,
      })
      .then(response => setAttempt(response.data))
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [id]);

  return (
    <Card.Root>
      <Card.Header>
        <Card.Title>
          <Trans message="Marketplace payment attempt" />
        </Card.Title>
      </Card.Header>
      <Card.Content>
        {error && (
          <p role="alert">
            <Trans message="Unable to load this payment attempt." />
          </p>
        )}
        {!error && !attempt && (
          <p role="status">
            <Trans message="Loading payment attempt…" />
          </p>
        )}
        {attempt && (
          <dl className="grid gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt>
                <Trans message="Reference" />
              </dt>
              <dd className="break-all">{attempt.reference}</dd>
            </div>
            <div>
              <dt>
                <Trans message="Status" />
              </dt>
              <dd>{attempt.status}</dd>
            </div>
            <div>
              <dt>
                <Trans message="Expected amount" />
              </dt>
              <dd>
                {formatMoneyFromCents(attempt.amount_cents, attempt.currency)}
              </dd>
            </div>
          </dl>
        )}
      </Card.Content>
    </Card.Root>
  );
}

function PaymentHealthPanel({health}: {health?: PaymentHealth}) {
  if (!health) {
    return null;
  }

  const webhookTone = health.webhooks.failed_count_24h ? 'warning' : 'positive';
  const schedulerTone =
    health.scheduler.status === 'running' ? 'positive' : 'warning';
  const queueTone = health.queue.status === 'running' ? 'positive' : 'warning';

  return (
    <Card.Root size="sm" className="gap-3">
      <Card.Header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <Card.Title>
            <Trans message="Payment health" />
          </Card.Title>
          <Card.Description>
            <Trans message="Live operational signals for payment fulfillment. No payment can be marked paid here." />
          </Card.Description>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<a href="/horizon" target="_blank" rel="noreferrer" />}
          >
            <Trans message="Open Horizon" />
            <ExternalLinkIcon />
          </Button>
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link to="/admin/logs/schedule" />}
          >
            <Trans message="Schedule log" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            nativeButton={false}
            render={<Link to="/admin/logs/outgoing-email" />}
          >
            <Trans message="Email log" />
          </Button>
        </div>
      </Card.Header>
      <Card.Content className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <HealthCard
          label="Queue worker"
          icon={<MailCheckIcon />}
          tone={queueTone}
          value={queueStatusLabel(health.queue.status)}
          description={
            health.queue.failed_jobs_count
              ? `${health.queue.failed_jobs_count} failed job${health.queue.failed_jobs_count === 1 ? '' : 's'}`
              : 'No failed jobs'
          }
        />
        <HealthCard
          label="Scheduler"
          icon={<CalendarClockIcon />}
          tone={schedulerTone}
          value={health.scheduler.status === 'running' ? 'Running' : 'Inactive'}
          description={
            health.scheduler.last_heartbeat_at
              ? `Heartbeat ${formatDate(health.scheduler.last_heartbeat_at)}`
              : 'No recent heartbeat'
          }
        />
        <HealthCard
          label="Chapa webhooks"
          icon={<WebhookIcon />}
          tone={webhookTone}
          value={`${health.webhooks.received_count_24h} in 24h`}
          description={
            health.webhooks.latest
              ? webhookStatusLabel(
                  health.webhooks.latest.status,
                  health.webhooks.latest.failure_reason,
                )
              : 'No webhook deliveries yet'
          }
        />
        <HealthCard
          label="Unverified payments"
          icon={<CircleAlertIcon />}
          tone={
            health.payments.pending_count || health.payments.failed_count
              ? 'warning'
              : 'positive'
          }
          value={`${health.payments.pending_count} pending`}
          description={`${health.payments.failed_count} failed`}
        />
      </Card.Content>
    </Card.Root>
  );
}

function HealthCard({
  label,
  value,
  description,
  icon,
  tone,
}: {
  label: string;
  value: string;
  description: string;
  icon: ReactNode;
  tone: 'positive' | 'warning';
}) {
  const iconClass =
    tone === 'positive'
      ? 'text-positive bg-positive/10'
      : 'text-warning bg-warning/10';
  return (
    <div className="rounded-card border p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            <Trans message={label} />
          </p>
          <p className="mt-1 font-semibold tracking-tight">
            <Trans message={value} />
          </p>
        </div>
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-card-sm [&>svg]:size-4 ${iconClass}`}
        >
          {icon}
        </span>
      </div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        <Trans message={description} />
      </p>
    </div>
  );
}

function queueStatusLabel(status: PaymentHealth['queue']['status']) {
  return status === 'running'
    ? 'Running'
    : status === 'paused'
      ? 'Paused'
      : status === 'not_configured'
        ? 'Not configured'
        : status === 'unavailable'
          ? 'Unavailable'
          : 'Inactive';
}

function webhookStatusLabel(
  status: NonNullable<PaymentHealth['webhooks']['latest']>['status'],
  reason?: string | null,
) {
  if (status === 'fulfilled') return 'Latest payment fulfilled';
  if (status === 'duplicate') return 'Latest delivery already processed';
  if (status === 'rejected')
    return reason === 'invalid_signature'
      ? 'Latest signature rejected'
      : 'Latest delivery rejected';
  return 'Latest verification failed';
}

function TransactionDetails({
  transaction,
  onClose,
}: {
  transaction?: Transaction;
  onClose: () => void;
}) {
  return (
    <Dialog.Root open={!!transaction} onOpenChange={open => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop />
        <Dialog.Content className="sm:max-w-lg">
          <Dialog.Header>
            <Dialog.Title>
              <WalletCardsIcon />
              <Trans message="Transaction details" />
            </Dialog.Title>
            <Dialog.Description>
              <Trans message="Safe payment identifiers and verification state for this checkout attempt." />
            </Dialog.Description>
          </Dialog.Header>
          <Dialog.Body>
            {transaction && (
              <div className="space-y-4">
                <div className="flex items-center justify-between rounded-input bg-muted/60 p-3">
                  <div>
                    <p className="text-xs text-muted-foreground">
                      <Trans message="Status" />
                    </p>
                    <div className="mt-1">
                      <StatusBadge status={transaction.status} />
                    </div>
                  </div>
                  <p className="text-lg font-semibold">
                    {formatMoney(transaction.amount, transaction.currency)}
                  </p>
                </div>
                <DetailRow label="Payment type">
                  <TransactionType transaction={transaction} />
                </DetailRow>
                <DetailRow label="Target">
                  {transaction.target.name ?? (
                    <Trans message="Unavailable target" />
                  )}
                </DetailRow>
                <DetailRow label="Customer">
                  {transaction.buyer_name ??
                    transaction.target.customer ??
                    transaction.buyer_email ?? (
                      <Trans message="No customer email" />
                    )}
                </DetailRow>
                <DetailRow label="Linket reference" mono>
                  {transaction.tx_ref}
                </DetailRow>
                <DetailRow label="Chapa transaction ID" mono>
                  {transaction.gateway_transaction_id ?? (
                    <Trans message="Awaiting verification" />
                  )}
                </DetailRow>
                <DetailRow label="Created">
                  {transaction.created_at ? (
                    formatDate(transaction.created_at)
                  ) : (
                    <Trans message="—" />
                  )}
                </DetailRow>
                <DetailRow label="Verified">
                  {transaction.verified_at ? (
                    formatDate(transaction.verified_at)
                  ) : (
                    <Trans message="Not verified yet" />
                  )}
                </DetailRow>
                {transaction.status !== 'paid' && (
                  <PaymentGuidance transaction={transaction} />
                )}
              </div>
            )}
          </Dialog.Body>
          <Dialog.Footer className="py-4">
            <Dialog.CloseButton>
              <Trans message="Close" />
            </Dialog.CloseButton>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PaymentGuidance({transaction}: {transaction: Transaction}) {
  return (
    <Alert.Root variant="warning" fillStyle="subtleFill">
      <Alert.Title>
        <Trans message="Safe next step" />
      </Alert.Title>
      <Alert.Description>
        {transaction.status === 'pending' ? (
          <Trans message="Waiting for Chapa verification. Check the reference in Chapa and allow the signed webhook or callback to finish processing." />
        ) : transaction.failure_reason === 'payment_initialization_failed' ||
          transaction.failure_reason === 'missing_checkout_url' ? (
          <Trans message="Checkout could not be initialized. Ask the customer to begin a fresh checkout." />
        ) : (
          <Trans message="Payment verification did not match the expected reference, amount, or ETB currency. Review the Chapa reference before asking the customer to start again." />
        )}
      </Alert.Description>
      <Alert.Description className="text-xs">
        <Trans message="Do not grant access manually. Only verified Chapa payments can unlock purchases." />
      </Alert.Description>
    </Alert.Root>
  );
}

function DetailRow({
  label,
  children,
  mono = false,
}: {
  label: string;
  children: ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="grid gap-1 border-b pb-3 last:border-0 last:pb-0 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <p className="text-sm text-muted-foreground">
        <Trans message={label} />
      </p>
      <div
        className={mono ? 'font-mono text-xs leading-5 break-all' : 'text-sm'}
      >
        {children}
      </div>
    </div>
  );
}

function InfoTrigger() {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label="Review Chapa checkout attempts and their verified payment state. Only Chapa verification can change a payment to paid."
          />
        }
      >
        <InfoIcon className="size-4" />
      </Tooltip.Trigger>
      <Tooltip.Content>
        <Trans message="Review Chapa checkout attempts and their verified payment state. Only Chapa verification can change a payment to paid." />
      </Tooltip.Content>
    </Tooltip.Root>
  );
}
