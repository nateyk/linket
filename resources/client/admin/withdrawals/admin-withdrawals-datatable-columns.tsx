import {Badge} from '@shadcn/badge/badge';
import {SortableHeader} from '@shadcn/table/utils/sortable-header';
import {ColumnDef} from '@tanstack/react-table';
import {FormattedDate} from '@ui/i18n/formatted-date';
import {formatMoney} from '@ui/i18n/format-money';
import {Trans} from '@ui/i18n/trans';
import {Link} from 'react-router';

export type PayoutStatus =
  | 'requested'
  | 'processing'
  | 'paid'
  | 'rejected'
  | 'cancelled';

export type Payout = {
  id: number;
  amount_cents: number;
  currency: string;
  status: PayoutStatus;
  account_holder_snapshot?: string | null;
  bank_code_snapshot?: string | null;
  masked_destination?: string | null;
  payout_destination?: string | null;
  payout_method_label?: string | null;
  withdrawal_method_name?: string | null;
  created_at: string;
  creator?: {id: number; name: string; email: string};
  latest_payout_intent?: {status: string} | null;
};

const statusLabels: Record<PayoutStatus, string> = {
  requested: 'Requested',
  processing: 'Processing',
  paid: 'Paid',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const adminWithdrawalsColumns: ColumnDef<Payout>[] = [
  {
    id: 'id',
    accessorKey: 'id',
    enableSorting: true,
    size: 112,
    header: ({column}) => (
      <SortableHeader column={column}>
        <Trans message="ID" />
      </SortableHeader>
    ),
    cell: ({row}) => <WithdrawalActionsButton payout={row.original} />,
  },
  {
    id: 'creator',
    size: 200,
    header: () => <Trans message="Creator" />,
    cell: ({row}) => {
      const creator = row.original.creator;
      return (
        <div className="min-w-0">
          <p className="truncate font-medium">{creator?.name ?? '—'}</p>
          <p className="truncate text-xs text-muted-foreground">
            {creator?.email}
          </p>
        </div>
      );
    },
  },
  {
    id: 'method',
    size: 210,
    header: () => <Trans message="Method" />,
    cell: ({row}) => (
      <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
        <span className="truncate">
          {row.original.payout_method_label ??
            row.original.withdrawal_method_name ?? (
              <Trans message="Not specified" />
            )}
        </span>
        {row.original.bank_code_snapshot && (
          <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] uppercase">
            {row.original.bank_code_snapshot}
          </span>
        )}
      </div>
    ),
  },
  {
    id: 'amount_cents',
    accessorKey: 'amount_cents',
    enableSorting: true,
    size: 120,
    header: ({column}) => (
      <SortableHeader column={column}>
        <Trans message="Amount" />
      </SortableHeader>
    ),
    cell: ({row}) => (
      <span className="font-semibold">
        {formatMoney(row.original.amount_cents, row.original.currency)}
      </span>
    ),
  },
  {
    id: 'status',
    size: 120,
    header: () => <Trans message="Status" />,
    cell: ({row}) => <WithdrawalStatusBadge status={row.original.status} />,
  },
  {
    id: 'transfer_status',
    size: 145,
    header: () => <Trans message="Transfer" />,
    cell: ({row}) => (
      <TransferStatusBadge status={row.original.latest_payout_intent?.status} />
    ),
  },
  {
    id: 'created_at',
    accessorKey: 'created_at',
    enableSorting: true,
    size: 160,
    header: ({column}) => (
      <SortableHeader column={column}>
        <Trans message="Requested" />
      </SortableHeader>
    ),
    cell: ({row}) => (
      <time>
        <FormattedDate date={row.original.created_at} />
      </time>
    ),
  },
];

export function WithdrawalActionsButton({payout}: {payout: Payout}) {
  return (
    <Link
      className="inline-flex min-h-9 flex-col items-start justify-center rounded-button px-1 py-1 text-start text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-foreground"
      to={`/admin/withdrawals/${payout.id}/review`}
      aria-label={`Review withdrawal #${payout.id}`}
    >
      <span className="font-medium tabular-nums">#{payout.id}</span>
      <span className="text-xs text-muted-foreground">
        <Trans message="Review" />
      </span>
    </Link>
  );
}

const transferLabels: Record<string, string> = {
  prepared: 'Prepared',
  submitted: 'Unconfirmed',
  provider_pending: 'Queued',
  requires_action: 'Needs action',
  successful: 'Settled',
  failed: 'Failed',
  needs_review: 'Needs investigation',
};

function TransferStatusBadge({status}: {status?: string}) {
  if (!status) {
    return (
      <span className="text-xs text-muted-foreground">
        <Trans message="Not submitted" />
      </span>
    );
  }

  const variant =
    status === 'successful'
      ? 'positive'
      : status === 'failed'
        ? 'destructive'
        : status === 'requires_action' ||
            status === 'needs_review' ||
            status === 'submitted'
          ? 'warning'
          : 'outline';
  return (
    <Badge variant={variant}>
      <Trans message={transferLabels[status] ?? status.replaceAll('_', ' ')} />
    </Badge>
  );
}

function WithdrawalStatusBadge({status}: {status: PayoutStatus}) {
  const variants: Record<
    PayoutStatus,
    'outline' | 'positive' | 'destructive' | 'warning'
  > = {
    requested: 'warning',
    processing: 'outline',
    paid: 'positive',
    rejected: 'destructive',
    cancelled: 'outline',
  };
  return (
    <Badge variant={variants[status]}>
      <Trans message={statusLabels[status]} />
    </Badge>
  );
}
