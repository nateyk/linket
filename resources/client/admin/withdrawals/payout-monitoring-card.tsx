import {Card} from '@shadcn/card/card';
import {Badge} from '@shadcn/badge/badge';
import {Trans} from '@ui/i18n/trans';
import {formatMoney} from '@ui/i18n/format-money';
import {formatPayoutDate} from '@app/dashboard/digital-products/payout-presentation';

export type PayoutMonitoring = {
  health: 'pending' | 'needs_review' | 'inactive';
  merchant_mode?: string | null;
  verification_failures: number;
  next_verification_at?: string | null;
  events: {
    id: number;
    source: string;
    outcome: string;
    intent_status: string;
    error_code?: string | null;
    http_status?: number | null;
    approved_amount_cents: number;
    provider_amount_cents?: number | null;
    provider_charge_cents?: number | null;
    currency: string;
    created_at: string;
  }[];
};

export function PayoutMonitoringCard({monitoring}: {monitoring: PayoutMonitoring}) {
  return (
    <Card>
      <Card.Header>
        <Card.Title><Trans message="Provider monitoring" /></Card.Title>
        <Card.Description><Trans message="Verification schedule and latest 20 financial events." /></Card.Description>
      </Card.Header>
      <Card.Content className="space-y-4">
        {monitoring.health === 'needs_review' && (
          <p role="status" className="text-sm text-destructive">
            <Trans message="Needs investigation. Keep funds reserved until a verified outcome; do not resend." />
          </p>
        )}
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-muted-foreground"><Trans message="Originating merchant mode" /></dt>
            <dd>{monitoring.merchant_mode ?? <Trans message="Unknown (legacy)" />}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground"><Trans message="Consecutive verification failures" /></dt>
            <dd>{monitoring.verification_failures}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground"><Trans message="Next automatic verification" /></dt>
            <dd>{formatPayoutDate(monitoring.next_verification_at)}</dd>
          </div>
        </dl>
        {monitoring.events.length === 0 ? (
          <p className="text-sm text-muted-foreground"><Trans message="No provider audit events recorded yet." /></p>
        ) : (
          <ol className="divide-y">
            {monitoring.events.map(event => (
              <li key={event.id} className="space-y-1 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium"><Trans message={event.source} /> · <Trans message={event.outcome} /></span>
                  <Badge variant="outline">{event.intent_status}</Badge>
                  <span className="text-xs text-muted-foreground">{formatPayoutDate(event.created_at)}</span>
                </div>
                {event.error_code && (
                  <p className="text-xs text-destructive">{event.error_code}{event.http_status != null ? ` · HTTP ${event.http_status}` : ''}</p>
                )}
                {event.provider_amount_cents != null && (
                  <p className="text-xs text-muted-foreground"><Trans message="Verified provider amount:" /> {formatMoney(event.provider_amount_cents, event.currency)}</p>
                )}
                {event.provider_charge_cents != null && (
                  <p className="text-xs text-muted-foreground"><Trans message="Provider charge:" /> {formatMoney(event.provider_charge_cents, event.currency)}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Card.Content>
    </Card>
  );
}
