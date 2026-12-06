import {ProBeamFrame, proBeamButtonClassName} from '@common/billing/upgrade/pro-border-beam';
import {Gem} from 'lucide-react';
import {cn} from '@ui/utils/cn';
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
  proBeam?: boolean;
}

export function ChapaCheckoutForm({productId, priceId, unavailableReason, label = 'Pay', variant = 'default', proBeam = false}: ChapaCheckoutFormProps) {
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
        ? 'The plan price has changed or we could not safely resolve your previous payment. Check Billing before trying again.'
        : apiErrorStatusIs(reason, 503)
          ? 'Payments are temporarily unavailable. Please try again later.'
          : 'We could not open the payment page. Please try again.');
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const message = unavailableReason ?? error;

  const disabled = submitting || Boolean(unavailableReason);
  const button = (
      <Button
        type="button"
        color="primary"
        variant={proBeam ? 'outline' : variant}
        className={cn('min-h-11 w-full', proBeam && proBeamButtonClassName)}
        size="lg"
        disabled={disabled}
        aria-busy={submitting}
        aria-describedby={message ? statusId : undefined}
        onClick={() => void startCheckout()}
      >
        {submitting ? <Spinner /> : proBeam && <Gem aria-hidden="true" className="size-4 text-primary" />}
        <Trans message={submitting ? 'Opening payment page...' : label} />
      </Button>
  );

  return (
    <div className="space-y-3">
      {proBeam ? <ProBeamFrame className="w-full" active={!disabled}>{button}</ProBeamFrame> : button}
      {message && (
        <p id={statusId} role="alert" className="text-sm/6 text-destructive">
          <Trans message={message} />
        </p>
      )}
    </div>
  );
}
