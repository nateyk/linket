import {listProductsOptions} from '@common/admin/subscriptions/products-queries';
import {useRequiredParams} from '@common/ui/navigation/use-required-params';
import {Card} from '@shadcn/card/card';
import {useSuspenseQuery} from '@tanstack/react-query';
import {FormattedCurrency} from '@ui/i18n/formatted-currency';
import {Trans} from '@ui/i18n/trans';
import type {ReactNode} from 'react';
import {ProductFeatureList} from '../pricing-table/product-feature-list';

interface CheckoutProductSummaryProps {
  showBillingLine?: boolean;
  paymentAction?: ReactNode;
}
export function CheckoutProductSummary({showBillingLine = true, paymentAction}: CheckoutProductSummaryProps) {
  const {productId, priceId} = useRequiredParams(['productId', 'priceId']);
  const productsQuery = useSuspenseQuery(listProductsOptions());
  const product = productsQuery.data?.data.find(p => `${p.id}` === productId);
  const price = product?.prices?.find(p => `${p.id}` === priceId);

  if (!product || !price) return null;

  // Linket is single-profile: never advertise a disabled workspace feature.
  const visibleProduct = {
    ...product,
    pricing_features: product.pricing_features?.filter(feature => !/workspace/i.test(feature)) ?? [],
    feature_list: product.feature_list.filter(feature => !/workspace/i.test(feature)),
  };

  return (
    <section aria-labelledby="checkout-summary-heading">
      <Card.Root className="gap-0 border border-border bg-card py-0 shadow-none ring-0">
        <Card.Header className="gap-0 px-6 pt-6 pb-0 sm:px-8 sm:pt-8">
          {paymentAction ? (
            <h2 id="checkout-summary-heading" className="text-lg font-semibold text-foreground">
              <Trans message={product.name} />
            </h2>
          ) : (
            <>
              <h2 id="checkout-summary-heading" className="text-sm font-medium text-muted-foreground"><Trans message="Order summary" /></h2>
              <div className="mt-4 text-xl font-semibold"><Trans message={product.name} /></div>
              {product.description && <p className="mt-1 text-sm/6 text-muted-foreground">{product.description}</p>}
            </>
          )}
          <div className="mt-4 flex flex-wrap items-baseline gap-2">
            <div className="text-4xl font-semibold tracking-tight tabular-nums text-foreground">
              <FormattedCurrency value={price.amount} currency={price.currency} />
            </div>
            <div className="text-sm text-muted-foreground">
              {price.interval_count === 1 ? <Trans message="per :interval" values={{interval: price.interval}} /> : <Trans message="every :count :interval" values={{count: price.interval_count, interval: price.interval}} />}
            </div>
          </div>
          {paymentAction && <p className="mt-2 text-xs text-muted-foreground"><Trans message="Amount due today" /></p>}
        </Card.Header>
        <Card.Content className="px-6 pb-6 sm:px-8">
          <ProductFeatureList product={visibleProduct} />
          {!paymentAction && showBillingLine && (
            <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-5 font-semibold">
              <span><Trans message="Billed today" /></span>
              <span className="text-lg tabular-nums"><FormattedCurrency value={price.amount} currency={price.currency} /></span>
            </div>
          )}
        </Card.Content>
        {paymentAction && (
          <Card.Footer className="block px-6 pt-0 pb-6 sm:px-8 sm:pb-8">
            {paymentAction}
          </Card.Footer>
        )}
      </Card.Root>
    </section>
  );
}
