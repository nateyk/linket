export type SettlementAmounts = {
  net_amount_cents: number;
  charge_cents: number;
};

const activityLabels: Record<string, string> = {
  requested: 'Withdrawal requested',
  processing: 'Approved for processing',
  chapa_transfer_submitted: 'Transfer submitted',
  paid: 'Payment settled',
  rejected: 'Withdrawal rejected',
  cancelled: 'Withdrawal cancelled',
};

export function payoutActivityLabel(action: string): string {
  return activityLabels[action] ?? action.replaceAll('_', ' ');
}

export function formatPayoutDate(value?: string | null): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
