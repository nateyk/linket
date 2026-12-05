import {listProductsOptions} from '@common/admin/subscriptions/products-queries';
import {useRequiredParams} from '@common/ui/navigation/use-required-params';
import {useSuspenseQuery} from '@tanstack/react-query';
import {FormattedCurrency} from '@ui/i18n/formatted-currency';
import {Trans} from '@ui/i18n/trans';
import {ProductFeatureList} from '../pricing-table/product-feature-list';

interface CheckoutProductSummaryProps {
  showBillingLine?: boolean;
}
export function CheckoutProductSummary({showBillingLine = true}: CheckoutProductSummaryProps) {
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
    <section aria-labelledby="checkout-summary-heading" className="rounded-card border border-border bg-card p-5 sm:p-6">
      <h2 id="checkout-summary-heading" className="text-sm font-medium text-muted-foreground"><Trans message="Order summary" /></h2>
      <div className="mt-4 text-xl font-semibold"><Trans message={product.name} /></div>
      {product.description && <p className="mt-1 text-sm/6 text-muted-foreground">{product.description}</p>}
      <div className="mt-4 flex flex-wrap items-baseline gap-2">
        <div className="text-3xl font-semibold tracking-tight tabular-nums">
          <FormattedCurrency value={price.amount} currency={price.currency} />
        </div>
        <div className="text-sm text-muted-foreground">
          {price.interval_count === 1 ? <Trans message="per :interval" values={{interval: price.interval}} /> : <Trans message="every :count :interval" values={{count: price.interval_count, interval: price.interval}} />}
        </div>
      </div>
      <ProductFeatureList product={visibleProduct} />
      {showBillingLine && (
        <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-5 font-semibold">
          <span><Trans message="Billed today" /></span>
          <span className="text-lg tabular-nums"><FormattedCurrency value={price.amount} currency={price.currency} /></span>
        </div>
      )}
    </section>
  );
}
