import {apiErrorStatusIs} from '@common/http/errors/parsed-api-error';
import {apiClient} from '@common/http/query-client';
import {Button} from '@shadcn/button/button';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {ArrowRightIcon, LandmarkIcon} from 'lucide-react';
import {useRef, useState} from 'react';

export function ChapaCheckoutForm({productId, priceId}: {productId: string; priceId: string}) {
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  const startCheckout = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    setError(undefined);
    try {
      const {data} = await apiClient.post<{checkout_url: string}>('/api/v1/billing/chapa/checkout', {
        product_id: Number(productId), price_id: Number(priceId),
      });
      if (typeof data?.checkout_url !== 'string' || new URL(data.checkout_url).protocol !== 'https:') {
        throw new Error('Invalid checkout URL');
      }
      window.location.assign(data.checkout_url);
    } catch (reason) {
      setError(apiErrorStatusIs(reason, 409)
        ? 'The plan price has changed. Return to pricing and select your plan again.'
        : apiErrorStatusIs(reason, 503)
          ? 'Chapa payments are temporarily unavailable. Please try again later.'
          : 'We could not open Chapa checkout. Please try again.');
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-card-sm border border-primary/40 bg-primary/5 p-4">
        <LandmarkIcon aria-hidden="true" className="size-6 shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Chapa</p>
          <p className="mt-1 text-sm text-muted-foreground"><Trans message="Hosted payment in Ethiopian birr (ETB)" /></p>
        </div>
      </div>
      <p className="text-sm/6 text-muted-foreground"><Trans message="You will continue to Chapa to complete your payment, then return to Linket for confirmation." /></p>
      <Button type="button" color="primary" className="min-h-12 w-full" size="lg" disabled={submitting} aria-busy={submitting} onClick={() => void startCheckout()}>
        {submitting && <Spinner />}
        <Trans message={submitting ? 'Opening Chapa...' : 'Continue to Chapa'} />
        {!submitting && <ArrowRightIcon aria-hidden="true" />}
      </Button>
      {error && <p role="alert" className="text-sm text-destructive"><Trans message={error} /></p>}
    </div>
  );
}
