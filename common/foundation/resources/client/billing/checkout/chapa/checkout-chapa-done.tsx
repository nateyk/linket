import {apiClient} from '@common/http/query-client';
import {Button, LinkButton} from '@shadcn/button/button';
import {Spinner} from '@shadcn/spinner/spinner';
import {useQuery} from '@tanstack/react-query';
import {Trans} from '@ui/i18n/trans';
import {AlertCircleIcon, CheckCircle2Icon, RefreshCwIcon} from 'lucide-react';
import {useSearchParams} from 'react-router';
import {CheckoutLayout} from '../checkout-layout';

export function Component() {
  const [params] = useSearchParams();
  const txRef = params.get('tx_ref');
  const query = useQuery({
    queryKey: ['chapa-subscription-status', txRef],
    enabled: Boolean(txRef),
    retry: false,
    queryFn: async ({signal}) => (await apiClient.get<{status: string}>(`/api/v1/billing/chapa/transactions/${encodeURIComponent(txRef!)}`, {signal})).data,
    refetchInterval: query => query.state.status === 'error' || query.state.data?.status !== 'pending' ? false : 3000,
  });

  const status = query.data?.status;
  const paid = status === 'paid';
  const failed = status === 'failed' || status === 'cancelled' || status === 'expired';
  const unavailable = !txRef || query.isError || (status != null && status !== 'pending' && !paid && !failed);
  const pending = !paid && !failed && !unavailable;

  return (
    <CheckoutLayout>
      <section className="space-y-5 rounded-card border border-border bg-card p-6 text-center sm:p-8" aria-live="polite">
        {paid ? <CheckCircle2Icon className="mx-auto size-10 text-positive" aria-hidden="true" /> : pending ? <Spinner className="mx-auto size-10 text-primary" /> : <AlertCircleIcon className="mx-auto size-10 text-destructive" aria-hidden="true" />}
        <div>
          <h1 className="text-2xl font-semibold"><Trans message={paid ? 'Subscription active' : failed ? 'Payment not completed' : unavailable ? 'Payment status unavailable' : 'Finalizing your payment'} /></h1>
          <p className="mt-2 text-sm/6 text-muted-foreground"><Trans message={paid ? 'Your Chapa payment was confirmed.' : failed ? 'Your payment was not confirmed. Review your billing history before attempting another payment.' : unavailable ? 'We could not retrieve your payment status. Check billing or refresh the status before paying again.' : 'We are verifying your Chapa payment. Please do not pay again while verification is pending.'} /></p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {txRef && !paid && !failed && <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}><RefreshCwIcon /><Trans message="Refresh status" /></Button>}
          <LinkButton to="/account-settings/billing" reloadDocument><Trans message="View billing" /></LinkButton>
        </div>
      </section>
    </CheckoutLayout>
  );
}
