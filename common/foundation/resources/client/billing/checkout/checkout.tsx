import {listProductsOptions} from '@common/admin/subscriptions/products-queries';
import {useRequiredParams} from '@common/ui/navigation/use-required-params';
import {LinkButton} from '@shadcn/button/button';
import {useSuspenseQuery} from '@tanstack/react-query';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {ArrowLeftIcon} from 'lucide-react';
import {Navigate} from 'react-router';
import {CheckoutLayout} from './checkout-layout';
import {CheckoutProductSummary} from './checkout-product-summary';
import {ChapaCheckoutForm} from './chapa/chapa-checkout-form';

export function Component() {
  const {productId, priceId} = useRequiredParams(['productId', 'priceId']);
  const productsQuery = useSuspenseQuery(listProductsOptions());
  const {billing} = useSettings();

  const product = productsQuery.data?.data.find(p => `${p.id}` === productId);
  const price = product?.prices?.find(p => `${p.id}` === priceId);

  if (!product || !price || !product.active || product.free) {
    return <Navigate to="/pricing" replace />;
  }

  const supportedPrice =
    price.currency.toUpperCase() === 'ETB' &&
    (product.system_key !== 'pro' ||
      (price.interval === 'month' && price.interval_count === 1));
  const unavailableReason = !supportedPrice
    ? 'This plan price is not supported. Return to pricing to select an available plan.'
    : billing?.chapa?.checkout_available !== true
      ? 'Payments are temporarily unavailable. Please try again later.'
      : undefined;

  return (
    <CheckoutLayout>
      <div className="min-w-0 space-y-6">
        <div>
          <LinkButton to="/pricing" variant="ghost" size="sm" className="-ml-2 mb-3">
            <ArrowLeftIcon aria-hidden="true" />
            <Trans message="Back to pricing" />
          </LinkButton>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            <Trans message={product.system_key === 'pro' ? 'Upgrade to Pro' : 'Complete your subscription'} />
          </h1>
        </div>
        <CheckoutProductSummary
          paymentAction={
            <ChapaCheckoutForm
              productId={productId}
              priceId={priceId}
              unavailableReason={unavailableReason}
            />
          }
        />
        <p className="text-xs/5 text-muted-foreground">
          <Trans message="Your subscription starts after payment is confirmed. Renew when your next payment is due. Manage or cancel your plan in Billing. Previous payments are not refunded on cancellation unless legally required." />
        </p>
      </div>
    </CheckoutLayout>
  );
}
