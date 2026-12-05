import {apiErrorStatusIs} from '@common/http/errors/parsed-api-error';
import {apiClient} from '@common/http/query-client';
import {Button} from '@shadcn/button/button';
import {Spinner} from '@shadcn/spinner/spinner';
import {Trans} from '@ui/i18n/trans';
import {useId, useRef, useState} from 'react';

interface ChapaCheckoutFormProps {
  productId: string;
  priceId: string;
  unavailableReason?: string;
  label?: string;
  variant?: 'default' | 'outline';
}

export function ChapaCheckoutForm({productId, priceId, unavailableReason, label = 'Pay', variant = 'default'}: ChapaCheckoutFormProps) {
  const statusId = useId();
  const inFlight = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();

  const startCheckout = async () => {
    if (inFlight.current || unavailableReason) return;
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
          ? 'Payments are temporarily unavailable. Please try again later.'
          : 'We could not open the payment page. Please try again.');
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const message = unavailableReason ?? error;

  return (
    <div className="space-y-3">
      <Button
        type="button"
        color="primary"
        variant={variant}
        className="min-h-11 w-full"
        size="lg"
        disabled={submitting || Boolean(unavailableReason)}
        aria-busy={submitting}
        aria-describedby={message ? statusId : undefined}
        onClick={() => void startCheckout()}
      >
        {submitting && <Spinner />}
        <Trans message={submitting ? 'Opening payment page...' : label} />
      </Button>
      {message && (
        <p id={statusId} role="alert" className="text-sm/6 text-destructive">
          <Trans message={message} />
        </p>
      )}
    </div>
  );
}
