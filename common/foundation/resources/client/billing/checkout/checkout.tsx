import {listProductsOptions} from '@common/admin/subscriptions/products-queries';
import {useRequiredParams} from '@common/ui/navigation/use-required-params';
import {LinkButton} from '@shadcn/button/button';
import {useSuspenseQuery} from '@tanstack/react-query';
import {Trans} from '@ui/i18n/trans';
import {useSettings} from '@ui/settings/use-settings';
import {ArrowLeftIcon, LockKeyholeIcon} from 'lucide-react';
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

  const supportedPrice = price.currency.toUpperCase() === 'ETB' &&
    (product.system_key !== 'pro' || (price.interval === 'month' && price.interval_count === 1));

  return (
    <CheckoutLayout>
      <div className="min-w-0 space-y-6">
        <div>
          <LinkButton to="/pricing" variant="ghost" size="sm" className="-ml-2 mb-4">
            <ArrowLeftIcon /><Trans message="Back to pricing" />
          </LinkButton>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            <Trans message={product.system_key === 'pro' ? 'Upgrade to Pro' : 'Complete your subscription'} />
          </h1>
          <p className="mt-2 text-sm/6 text-muted-foreground">
            <Trans message="Review your plan and complete your payment securely." />
          </p>
        </div>
        <section aria-labelledby="checkout-payment-heading" className="rounded-card border border-border bg-card p-5 sm:p-6">
          <div className="mb-5 flex items-center gap-2">
            <LockKeyholeIcon className="size-5 text-muted-foreground" aria-hidden="true" />
            <h2 id="checkout-payment-heading" className="text-lg font-semibold"><Trans message="Payment method" /></h2>
          </div>
          {supportedPrice && billing?.chapa?.checkout_available === true ? (
            <ChapaCheckoutForm productId={productId} priceId={priceId} />
          ) : (
            <div role="alert" className="space-y-3 rounded-card-xs border border-border bg-muted/40 p-4">
              <p className="font-medium"><Trans message="Checkout is unavailable" /></p>
              <p className="text-sm/6 text-muted-foreground">
                <Trans message={supportedPrice ? 'Chapa payments are temporarily unavailable. Please try again later.' : 'This plan price is not supported. Return to pricing to select an available plan.'} />
              </p>
              <LinkButton to="/pricing" variant="outline" size="sm"><Trans message="View plans" /></LinkButton>
            </div>
          )}
        </section>
        <p className="text-xs/5 text-muted-foreground">
          <Trans message="Your subscription starts after payment is confirmed. Renew through Chapa when your next payment is due. Manage your subscription in Billing. Previous payments are not refunded on cancellation unless legally required." />
        </p>
      </div>
      <CheckoutProductSummary />
    </CheckoutLayout>
  );
}
