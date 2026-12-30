import {Badge} from '@shadcn/badge/badge';
import {Button} from '@shadcn/button/button';
import {Input} from '@shadcn/forms/input/input';
import {Select} from '@shadcn/forms/select/select';
import {Table} from '@shadcn/table/table';
import {formatMoney as formatMoneyFromCents} from '@ui/i18n/format-money';
import {Trans} from '@ui/i18n/trans';
import {EyeIcon, SearchIcon} from 'lucide-react';

export type Transaction = {
  id: number;
  uuid: string;
  tx_ref: string;
  purpose:
    | 'digital_product'
    | 'subscription'
    | 'subscription_initial'
    | 'subscription_renewal';
  amount: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed';
  gateway_transaction_id?: string | null;
  buyer_name?: string | null;
  buyer_email?: string | null;
  failure_reason?: string | null;
  verified_at?: string | null;
  created_at?: string | null;
  target: {type: string; name?: string | null; customer?: string | null};
};

export type Summary = {
  total_count: number;
  paid_count: number;
  pending_count: number;
  failed_count: number;
  paid_totals_by_currency?: Record<string, number>;
};

export type Pagination = {
  current_page: number;
  last_page: number;
  total: number;
};

export function PaymentTotals({
  summary,
  loading,
}: {
  summary?: Summary;
  loading: boolean;
}) {
  return (
    <section
      aria-label="Payment totals"
      aria-busy={loading}
      className="space-y-2"
    >
      <p className="text-xs text-muted-foreground">
        <Trans message="Payment transactions · matching current filters" />
      </p>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border bg-border sm:grid-cols-4 xl:grid-cols-6">
        <Metric
          label="Chapa transactions"
          value={summary?.total_count.toString()}
        />
        <Metric
          label="Verified payments"
          value={summary?.paid_count.toString()}
          tone="positive"
        />
        <Metric
          label="Pending"
          value={summary?.pending_count.toString()}
          tone="warning"
        />
        <Metric
          label="Failed"
          value={summary?.failed_count.toString()}
          tone="destructive"
        />
        <Metric
          label="Verified payment total"
          value={
            (summary?.paid_totals_by_currency &&
              Object.entries(summary.paid_totals_by_currency)
                .map(([currency, amount]) => formatMoney(amount, currency))
                .join(' · ')) ||
            undefined
          }
          note="Gross payments, not platform net revenue"
          className="col-span-2 sm:col-span-4 xl:col-span-2"
        />
      </div>
    </section>
  );
}

function Metric({
  label,
  value,
  tone,
  note,
  className = '',
}: {
  label: string;
  value?: string;
  tone?: 'positive' | 'warning' | 'destructive';
  note?: string;
  className?: string;
}) {
  return (
    <div className={`min-w-0 space-y-1 bg-card px-3 py-3 sm:px-4 ${className}`}>
      <p className="text-xs text-muted-foreground">
        <Trans message={label} />
      </p>
      <p
        className={`text-xl font-semibold break-words tabular-nums ${tone === 'positive' ? 'text-positive' : tone === 'warning' ? 'text-warning' : tone === 'destructive' ? 'text-destructive' : ''}`}
      >
        {value ?? '—'}
      </p>
      {note && (
        <p className="text-xs text-muted-foreground">
          <Trans message={note} />
        </p>
      )}
    </div>
  );
}

const statusOptions = {
  all: 'All statuses',
  paid: 'Paid',
  pending: 'Pending',
  failed: 'Failed',
} as const;

const purposeOptions = {
  all: 'All payment types',
  digital_product: 'Items',
  subscription: 'Subscriptions',
  subscription_initial: 'Initial subscriptions',
  subscription_renewal: 'Subscription renewals',
} as const;

type Filters = {
  search: string;
  dateFrom: string;
  dateTo: string;
  status: string;
  purpose: string;
};

export function PaymentFilters({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (change: Partial<Filters>) => void;
}) {
  const {search, dateFrom, dateTo, status, purpose} = filters;
  return (
    <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 xl:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
      <label className="min-w-0 space-y-1 min-[400px]:col-span-2 xl:col-span-1">
        <span className="text-xs text-muted-foreground">
          <Trans message="Search" />
        </span>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={event => {
              onChange({search: event.target.value});
            }}
            placeholder="Reference, email, or Chapa ID"
            aria-label="Search transactions"
            className="ps-9"
          />
        </div>
      </label>
      <label className="min-w-0 space-y-1">
        <span className="text-xs text-muted-foreground">
          <Trans message="From date" />
        </span>
        <Input
          type="date"
          aria-label="From date"
          value={dateFrom}
          onChange={event => {
            onChange({dateFrom: event.target.value});
          }}
          max={dateTo || undefined}
          className="w-full min-w-0"
        />
      </label>
      <label className="min-w-0 space-y-1">
        <span className="text-xs text-muted-foreground">
          <Trans message="To date" />
        </span>
        <Input
          type="date"
          value={dateTo}
          aria-label="To date"
          onChange={event => {
            onChange({dateTo: event.target.value});
          }}
          min={dateFrom || undefined}
          className="w-full min-w-0"
        />
      </label>
      <div className="min-w-0 space-y-1">
        <span className="text-xs text-muted-foreground">
          <Trans message="Status" />
        </span>
        <Select.Root
          value={status}
          onValueChange={value => {
            onChange({status: String(value)});
          }}
        >
          <Select.Trigger aria-label="Status" className="w-full min-w-0">
            <Select.Value>
              <Trans
                message={
                  statusOptions[status as keyof typeof statusOptions] ??
                  statusOptions.all
                }
              />
            </Select.Value>
          </Select.Trigger>
          <Select.Content>
            {Object.entries(statusOptions).map(([value, label]) => (
              <Select.Item key={value} value={value}>
                <Trans message={label} />
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </div>
      <div className="min-w-0 space-y-1">
        <span className="text-xs text-muted-foreground">
          <Trans message="Payment type" />
        </span>
        <Select.Root
          value={purpose}
          onValueChange={value => {
            onChange({purpose: String(value)});
          }}
        >
          <Select.Trigger aria-label="Payment type" className="w-full min-w-0">
            <Select.Value>
              <Trans
                message={
                  purposeOptions[purpose as keyof typeof purposeOptions] ??
                  purposeOptions.all
                }
              />
            </Select.Value>
          </Select.Trigger>
          <Select.Content>
            {Object.entries(purposeOptions).map(([value, label]) => (
              <Select.Item key={value} value={value}>
                <Trans message={label} />
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      </div>
    </div>
  );
}

export function PaymentTransactions({
  transactions,
  loading,
  error,
  isFiltering,
  pagination,
  onSelect,
  onPageChange,
}: {
  transactions: Transaction[];
  loading: boolean;
  error?: string;
  isFiltering: boolean;
  pagination?: Pagination;
  onSelect: (transaction: Transaction) => void;
  onPageChange: (page: number) => void;
}) {
  return (
    <>
      <div className="overflow-x-auto rounded-card border [&_td]:py-2 [&_th]:h-9">
        <Table.Root>
          <Table.Header>
            <Table.Row>
              <Table.Head>
                <Trans message="Reference" />
              </Table.Head>
              <Table.Head>
                <Trans message="Customer & target" />
              </Table.Head>
              <Table.Head>
                <Trans message="Amount" />
              </Table.Head>
              <Table.Head>
                <Trans message="Status" />
              </Table.Head>
              <Table.Head>
                <Trans message="Created" />
              </Table.Head>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {loading ? (
              <LoadingRows />
            ) : transactions.length ? (
              transactions.map(transaction => (
                <Table.Row key={transaction.uuid}>
                  <Table.Cell>
                    <Button
                      variant="link"
                      className="h-auto min-h-8 max-w-full justify-start px-0 py-1 text-start"
                      onClick={() => onSelect(transaction)}
                      aria-label={`View details #${transaction.id}`}
                    >
                      <EyeIcon aria-hidden="true" />
                      <Trans message="View details" />
                    </Button>
                    <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                      <TransactionType transaction={transaction} />
                      <span>#{transaction.id}</span>
                    </div>
                    <p
                      className="max-w-52 truncate font-mono text-xs text-muted-foreground"
                      title={transaction.tx_ref}
                    >
                      {transaction.tx_ref}
                    </p>
                  </Table.Cell>
                  <Table.Cell>
                    <p className="max-w-56 truncate font-medium">
                      {transaction.target.name ?? (
                        <Trans message="Unavailable target" />
                      )}
                    </p>
                    <p className="max-w-56 truncate text-xs text-muted-foreground">
                      {transaction.target.customer ??
                        transaction.buyer_email ?? (
                          <Trans message="No customer email" />
                        )}
                    </p>
                  </Table.Cell>
                  <Table.Cell className="font-medium">
                    {formatMoney(transaction.amount, transaction.currency)}
                  </Table.Cell>
                  <Table.Cell>
                    <StatusBadge status={transaction.status} />
                  </Table.Cell>
                  <Table.Cell className="whitespace-nowrap text-muted-foreground">
                    {transaction.created_at ? (
                      formatDate(transaction.created_at)
                    ) : (
                      <Trans message="—" />
                    )}
                  </Table.Cell>
                </Table.Row>
              ))
            ) : (
              <Table.Row>
                <Table.Cell colSpan={5} className="h-32 text-center">
                  <p className="font-medium">
                    {error ? (
                      <Trans message="Payment activity unavailable" />
                    ) : isFiltering ? (
                      <Trans message="No matching transactions" />
                    ) : (
                      <Trans message="No Chapa transactions yet" />
                    )}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {error ? (
                      <Trans message="Refresh to try again." />
                    ) : isFiltering ? (
                      <Trans message="Try a different search or filter." />
                    ) : (
                      <Trans message="Checkout attempts appear here as customers start payments." />
                    )}
                  </p>
                </Table.Cell>
              </Table.Row>
            )}
          </Table.Body>
        </Table.Root>
      </div>
      {pagination && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <Trans
            message="Page :page of :last · :total transactions"
            values={{
              page: pagination.current_page,
              last: pagination.last_page,
              total: pagination.total,
            }}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={loading || pagination.current_page <= 1}
              onClick={() => onPageChange(pagination.current_page - 1)}
            >
              <Trans message="Previous" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={
                loading || pagination.current_page >= pagination.last_page
              }
              onClick={() => onPageChange(pagination.current_page + 1)}
            >
              <Trans message="Next" />
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

function LoadingRows() {
  return (
    <>
      {Array.from({length: 5}, (_, index) => (
        <Table.Row key={index}>
          <Table.Cell colSpan={5}>
            <div className="h-7 animate-pulse rounded-input bg-muted" />
          </Table.Cell>
        </Table.Row>
      ))}
    </>
  );
}

export function TransactionType({transaction}: {transaction: Transaction}) {
  const labels: Record<Transaction['purpose'], string> = {
    digital_product: 'Digital product',
    subscription: 'Subscription',
    subscription_initial: 'Initial subscription',
    subscription_renewal: 'Subscription renewal',
  };
  return <Trans message={labels[transaction.purpose] ?? transaction.purpose} />;
}

export function StatusBadge({status}: {status: Transaction['status']}) {
  if (status === 'paid')
    return (
      <Badge variant="positive">
        <Trans message="Paid" />
      </Badge>
    );
  if (status === 'failed')
    return (
      <Badge variant="destructive">
        <Trans message="Failed" />
      </Badge>
    );
  return (
    <Badge variant="warning">
      <Trans message="Pending" />
    </Badge>
  );
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

// amounts from the payments API are in main units (e.g. 234.50), convert to cents
// before delegating to the shared formatter
export function formatMoney(amount: number, currency: string) {
  return formatMoneyFromCents(amount * 100, currency);
}
