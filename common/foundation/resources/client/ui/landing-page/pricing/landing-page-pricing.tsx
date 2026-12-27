import {listProductsOptions} from '@common/admin/subscriptions/products-queries';
import {BillingCycleRadio} from '@common/billing/pricing-table/billing-cycle-radio';
import {UpsellBillingCycle} from '@common/billing/pricing-table/find-best-price';
import {PricingTable} from '@common/billing/pricing-table/pricing-table';
import {useQuery} from '@tanstack/react-query';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import {Trans} from '@ui/i18n/trans';
import {useState} from 'react';

export type LandingPagePricingConfig = {
  name: 'pricing';
  title?: string;
  description?: string;
};

type Props = {
  config: LandingPagePricingConfig;
};

export function LandingPagePricing({config}: Props) {
  const query = useQuery({
    ...listProductsOptions(),
    staleTime: Infinity,
    initialData: () => {
      const products = getBootstrapData().loaders?.landingPage?.products;
      if (products) {
        return products;
      }
    },
  });
  const [selectedCycle, setSelectedCycle] =
    useState<UpsellBillingCycle>('monthly');
  return (
    <div
      className="mx-auto max-w-7xl scroll-mt-16 px-5 py-16 sm:px-6 sm:py-20 lg:px-8 lg:py-24"
      id="pricing-section"
    >
      <div className="mb-8 sm:mb-10">
        <div className="mx-auto max-w-4xl text-center">
          {config.title ? (
            <p className="text-sm font-semibold text-primary">
              <Trans message="Pricing" />
            </p>
          ) : null}
          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl lg:text-5xl">
            <Trans message={config.title || 'Pricing'} />
          </h2>
        </div>
        {config.description ? (
          <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-7 text-muted-foreground sm:text-lg">
            <Trans message={config.description} />
          </p>
        ) : null}
      </div>
      {query.data ? (
        <>
          <BillingCycleRadio
            products={query.data.data}
            selectedCycle={selectedCycle}
            onChange={setSelectedCycle}
            className="mb-8"
          />
          <PricingTable layout="landing" selectedCycle={selectedCycle} products={query.data.data} />
        </>
      ) : (
        <div className="space-y-3 text-center text-muted-foreground">
          <p role="status">{query.isError ? <Trans message="Pricing is temporarily unavailable." /> : <Trans message="Loading pricing…" />}</p>
          <a href="/pricing" className="text-primary underline underline-offset-4"><Trans message="View pricing" /></a>
        </div>
      )}
    </div>
  );
}
