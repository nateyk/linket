import {apiClient} from '@common/http/query-client';
import {Card} from '@shadcn/card/card';
import {Trans} from '@ui/i18n/trans';
import {useEffect, useState} from 'react';

type Readiness = {
  mode: 'test' | 'live' | 'unconfigured';
  enabled: boolean;
  approval_configured: boolean;
  admin_step_up_required: boolean;
};

export function ChapaPayoutReadinessCard() {
  const [readiness, setReadiness] = useState<Readiness>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient.get('/api/v1/admin/financial/chapa-payout-readiness')
      .then(response => { if (active) setReadiness(response.data.data as Readiness); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);

  return (
    <Card.Root>
      <Card.Header>
        <Card.Title><Trans message="Creator payouts" /></Card.Title>
        <Card.Description><Trans message="Payout approval is managed separately from checkout." /></Card.Description>
      </Card.Header>
      <Card.Content className="space-y-2 text-sm max-sm:px-3">
        {error ? <p role="alert" className="text-destructive"><Trans message="Unable to load payout status." /></p> : !readiness ? <p role="status"><Trans message="Loading payout status..." /></p> : (
          <>
            <dl className="divide-y divide-border">
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-muted-foreground"><Trans message="Transfer access" /></dt>
                <dd className="font-medium">{readiness.enabled && readiness.approval_configured ? readiness.mode === 'live' ? 'LIVE configured' : 'TEST configured' : 'Not ready'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2">
                <dt className="text-muted-foreground"><Trans message="Admin password confirmation" /></dt>
                <dd className="font-medium">{readiness.admin_step_up_required ? 'Required' : 'Optional'}</dd>
              </div>
            </dl>
            <p className="text-xs text-muted-foreground"><Trans message="Configure the transfer approval secret in Chapa credentials above. Verified settlement is still required." /></p>
          </>
        )}
      </Card.Content>
    </Card.Root>
  );
}
